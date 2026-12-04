/**
 * dsh-fairy-tts — host half of "start / stop the local GPT-SoVITS service".
 *
 * Why this lives on the host
 * --------------------------
 * A renderer cannot spawn a process, and it also cannot reach port 9880 directly
 * (different origin). So the settings page asks the host over its own same-origin
 * route, and the host owns the child process.
 *
 * Silent by design: the service is spawned through `pythonw.exe` with
 * `windowsHide: true` and its stdio redirected to a log file, so no console window
 * ever appears. The previous flow left a black cmd window on screen for the whole
 * model load.
 *
 *   GET  /dsh-fairy-tts/status
 *       → { ok, phase, pid, ready, detail, log }
 *   POST /dsh-fairy-tts/start
 *       → { ok, phase, pid }        (returns immediately; loading is async)
 *   POST /dsh-fairy-tts/stop
 *       → { ok, phase }
 *
 * `phase` is one of: stopped | starting | running | stopping | error.
 *
 * Security: loopback only, and the command line is built from fixed configured
 * paths — no part of it comes from the request body, so this route can never be
 * turned into an arbitrary-exec RCE.
 *
 * @module dsh-fairy-tts
 */
import { execFile, spawn } from 'node:child_process';
import { openSync, closeSync } from 'node:fs';
import { mkdir, stat, open, readFile } from 'node:fs/promises';
import { dirname, isAbsolute, join } from 'node:path';
import { allowLocal, optionalConnection } from './guard.js';

const ROUTE = '/dsh-fairy-tts';
/** How long to wait for the model to finish loading before giving up on `starting`. */
const READY_TIMEOUT = 180_000;
const READY_POLL_MS = 1200;
/** Same names the speak route honours, so one environment variable configures both. */
const REF_AUDIO_ENV = 'FAIRY_REF_AUDIO';
const REF_TEXT_ENV = 'FAIRY_REF_TEXT';

const sendJson = (res, status, body) => {
  if (res.writableEnded || res.destroyed) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
};

const allowLoopback = (req, res, connection) => allowLocal(req, res, sendJson, connection);

/**
 * Read a JSON request body with a hard size cap.
 *
 * The old version only stopped *collecting* past the limit: it never answered 413 and
 * never destroyed the socket, so a slow oversized body could hold the connection open
 * for as long as the client kept trickling bytes.
 *
 * @param req - the node:http request.
 * @param limit - maximum accepted bytes.
 * @returns the parsed body, `{}` for an empty body, or a Promise rejection.
 */
function readBody(req, limit = 8 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      req.destroy();
      reject(error);
    };
    req.on('data', (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > limit) {
        fail(new Error('请求体过大'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        resolve({});
      }
    });
    req.on('error', fail);
  });
}

/** Kill a process *and its children* — start_tts.py forks api_v2.py, so `/T` matters. */
function killTree(pid) {
  return new Promise((resolve) => {
    if (!pid) return resolve(false);
    execFile('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true }, (error) => {
      resolve(!error);
    });
  });
}

/** Run a helper process and return its stdout, or '' when it fails. */
function runQuiet(file, args) {
  return new Promise((resolve) => {
    execFile(file, args, { windowsHide: true, timeout: 8000 }, (error, stdout) => {
      resolve(error ? '' : String(stdout ?? ''));
    });
  });
}

/**
 * Find the PID listening on `port`, then decide whether it is **our own** service.
 *
 * Why this exists: DSH spawns `pythonw start_tts.py`, which spawns
 * `python api_v2.py`. When DSH restarts, the intermediate pythonw is killed but the
 * grandchild survives and keeps the port. The new host then sees a running service it
 * does not own (`state.pid === 0`), so `stop()` and `restart()` — correctly refusing to
 * kill arbitrary processes — both became no-ops. The settings page showed a live
 * "服务已就绪" next to a 「重新加载」 button that did nothing, which is exactly the
 * "摆设" complaint.
 *
 * The port owner is not arbitrary: its command line names `api_v2.py` and the same
 * `-p <port>`. Matching that proves it is the process this plugin is configured to
 * manage, so killing it is safe and is what the user asked for.
 *
 * @param port - the configured TTS port.
 * @returns the owner pid when it is provably ours, else 0.
 */
async function findOwnedPid(port) {
  if (!port) return 0;
  const table = await runQuiet('netstat', ['-ano', '-p', 'TCP']);
  let pid = 0;
  for (const line of table.split(/\r?\n/)) {
    const match = /^\s*TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)/.exec(line);
    if (match && Number(match[1]) === port) {
      pid = Number(match[2]);
      break;
    }
  }
  if (!pid) return 0;
  const command = await runQuiet('powershell.exe', [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`,
  ]);
  // Must name the API server AND our port; anything else is somebody else's process.
  const looksOurs = /api_v2\.py/i.test(command) && new RegExp(`-p\\s+${port}(\\s|$)`).test(command);
  return looksOurs ? pid : 0;
}

/**
 * Read a Schemastery volatile reference, or return the value unchanged.
 *
 * Every field in this plugin's Config is `.volatile()`, and Schemastery hands a
 * volatile field back as a **reference object** (`{ get, set }`) rather than the
 * declared value. So a raw `config.script` is an object, not a string. The
 * primary fix unwraps at the `apply()` boundary in lib/index.js; this helper is
 * defence in depth so a direct `createTtsService(rawConfig)` still behaves.
 *
 * @param value - a config field, possibly a reference.
 */
function deref(value) {
  if (value !== null && typeof value === 'object' && typeof value.get === 'function') {
    try {
      return value.get();
    } catch {
      return undefined;
    }
  }
  return value;
}

/**
 * Coerce one config value to a non-empty string, or fall back.
 *
 * Needed because the value may arrive as a volatile reference (see `deref`) or as
 * a boxed default, in which case a plain `String(v)` would yield the literal
 * "[object Object]" and put the log file in a directory named that. Anything that
 * is not a usable string falls back.
 */
function toPath(value, fallback) {
  const plain = deref(value);
  if (typeof plain === 'string') return plain.trim() || fallback;
  return fallback;
}

/**
 * Path defaults derived from the TTS script the user configured.
 *
 * The old defaults were absolute `F:\FairyVoice\...` constants — the developer's own disk
 * layout, packaged and shipped to every user. On any other machine they point at a file
 * that does not exist, so "start the voice service" fails with a path the user has never
 * seen. The only honest anchor is the script itself: a conda environment's `pythonw.exe`
 * sits next to it in practice, and logs belong in a subdirectory of that folder.
 *
 * @param script - the configured start script, already coerced to a string.
 */
function defaultsFor(script) {
  if (!script) return { python: '', logDir: '' };
  const home = dirname(script);
  return { python: join(home, 'pythonw.exe'), logDir: join(home, '_logs') };
}

export function createTtsService(config = {}) {
  const script = toPath(config.script, '');
  const defaults = defaultsFor(script);
  const python = toPath(config.python, defaults.python);
  // cwd follows the script instead of a hardcoded drive: relative imports inside the
  // script resolve against its own folder, which is the only layout that can work.
  const cwd = script ? dirname(script) : '';
  const port = Number(deref(config.port)) > 0 ? Number(deref(config.port)) : 9880;
  const logDir = toPath(config.logDir, defaults.logDir);
  // Warm-up uses the same timbre anchor as real synthesis. Both are user-supplied: no
  // built-in default may point at a path from the developer's machine.
  const refAudio = toPath(config.refAudio, toPath(process.env[REF_AUDIO_ENV], ''));
  const refText = toPath(config.refText, toPath(process.env[REF_TEXT_ENV], ''));
  const logFile = join(logDir, 'tts.host.log');
  // start_tts.py 把 api_v2.py 的输出重定向到这里；解析它就能看到模型加载到哪一步。
  const childLog = join(logDir, 'tts.child.log');
  const base = `http://127.0.0.1:${port}`;

  const state = {
    phase: 'stopped',
    pid: 0,
    detail: '',
    /** true once /docs answers, which is the real "model loaded" signal. */
    ready: false,
    /** true once a throwaway synthesis finished, i.e. the model is really in VRAM. */
    warmed: false,
    since: 0,
  };
  let child = null;
  let pollTimer = null;
  let readyDeadline = 0;
  let warmTimer = null;
  /** The 2.5 s "force the state regardless" timer in stop(); must not outlive dispose. */
  let stopTimer = null;
  /** 预热正在进行（含重试等待），防止 status() 每次轮询都再排一次。 */
  let warmPending = false;
  /** 预热放弃/失败的原因，仅用于排查，不阻塞 UI。 */
  let warmError = '';
  /** 自动启动只做一次（apply 可能因热更新重跑，重复 spawn 会撞端口）。 */
  let autoStarted = false;
  /** 预热超时后放弃：UI 不再显示进度条，按「可以朗读」处理。 */
  let warmedGaveUp = false;
  /**
   * tts.child.log 在本次启动之前已经有多少字节。
   *
   * 日志一直是追加写的，从来没清空过（上一轮留下的 2 MB tqdm 进度条还在文件里）。
   * readProgress() 只读尾部 32KB，于是读到的常常是**上一次**运行的「合成音频 100%」，
   * 「加载进度」就永远停在 90%，看着像卡死。记下起点，只解析本次启动写进去的部分。
   */
  let logOffset = 0;
  /**
   * 本次运行已经到达的最高加载阶段，以及到达它的时刻。
   *
   * 用来在两个相邻阶段之间做插值：实测 TTS Config(10%) 之后要等 8.6 秒才出现
   * Text2Semantic(25%)，中间那 8.6 秒如果不动，进度条就是一段死等。
   */
  let stageIndex = -1;
  let stageAt = 0;
  /** probeHealth() 的三态返回值。超时=busy，连接被拒=dead，别把忙当死。 */
  const PROBE_OK = 'ok';
  const PROBE_BUSY = 'busy';
  const PROBE_DEAD = 'dead';
  const WARM_TIMEOUT = 150_000;

  /**
   * Is GPT-SoVITS already listening on the port?
   *
   * Used to adopt an externally started service instead of spawning a second copy that
   * cannot bind. The old test was `status < 500`, so ANY HTTP server on the port — a dev
   * server, a proxy, an unrelated app — was adopted, `pid` stayed 0, and the plugin then
   * reported "running" while every synthesis failed. The user was left with no voice and
   * no error. Adoption now requires the OpenAPI document to look like GPT-SoVITS.
   *
   * Probe `/openapi.json`, NOT `/docs`. `/docs` is FastAPI's Swagger UI shell: a fixed
   * HTML page that only names the project as `<title>FastAPI - Swagger UI</title>` and
   * points at `/openapi.json`. It never mentions `tts` or `gpt-sovits`, so testing it
   * always failed — the service could be fully loaded and listening while this function
   * reported "not ready", and `start()` waited the whole 180 s timeout before giving up.
   * The route list this test is looking for only exists in the OpenAPI document.
   */
  /**
   * Tri-state health probe.
   *
   * Why not a boolean: GPT-SoVITS runs the whole inference **inside** the FastAPI request
   * handler, and its server is single-threaded. While it is synthesizing, the event loop
   * is blocked and even a trivial GET cannot be answered. Measured on this machine:
   *
   *     idle                /openapi.json   4-38 ms
   *     during a 13 s synth 12 probes       11 x TimeoutError
   *     during a 40 s synth 8 s timeout     still 4/6 failed, one answered at 7.9 s
   *
   * With the old boolean `probeReady(900)`, every status() poll during playback or
   * warm-up concluded "dead": measured **28/28** calls reported phase=stopped while the
   * service was alive and working. Each false death also cleared warmed/warmPending, so
   * the next poll re-adopted the service and queued another warm-up — which made it busy
   * again. A closed loop that never ended; the settings page looked stuck forever.
   *
   * So: only a **refused connection** (nothing listening) is death. A timeout is BUSY.
   *
   * @returns 'ok' | 'busy' | 'dead'
   */
  async function probeHealth(timeout = 2500) {
    try {
      const response = await fetch(`${base}/openapi.json`, {
        method: 'GET',
        signal: AbortSignal.timeout(timeout),
      });
      if (response.status >= 500) return PROBE_DEAD;
      // Must look like GPT-SoVITS's OpenAPI document: either it names the project, or it
      // documents the /tts path. Anything else on this port is not ours to adopt.
      const text = await response.text().catch(() => '');
      return /gpt[-_ ]?sovits/i.test(text) || /"\/tts"/.test(text) ? PROBE_OK : PROBE_DEAD;
    } catch (error) {
      // AbortSignal.timeout rejects with a TimeoutError DOMException. Anything that
      // answers too slowly is a working service under load, not a dead one.
      if (error?.name === 'TimeoutError' || error?.name === 'AbortError') return PROBE_BUSY;
      return PROBE_DEAD;
    }
  }

  /** Boolean view of probeHealth(): "still there" includes "too busy to answer". */
  async function probeReady(timeout = 2500) {
    return (await probeHealth(timeout)) !== PROBE_DEAD;
  }

  /**
   * Is the process we launched (or adopted) still alive?
   *
   * `process.kill(pid, 0)` sends no signal, it only asks the OS whether the pid exists —
   * verified on this machine: live pid -> no throw, dead pid -> ESRCH. This is the second
   * opinion that lets status() tell "crash" apart from "too busy to answer".
   *
   * pid 0 is the "not recognised / adopted from outside" sentinel, and on Windows
   * `process.kill(0, 0)` probes the CURRENT process group, so it always succeeds — it
   * would answer "alive" for a service we never proved we own. Treat 0 as unknown/dead.
   */
  function isAlive(pid) {
    if (!pid) return false;
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 预热：/docs 返回 200 只说明 HTTP 起来了，模型还没进显存。
   * 实测首次 /tts 要 63 秒、第二次 2.4 秒（差 26 倍），第一句话就卡在那 60 秒上。
   * 所以「就绪」之后立刻合成一个极短句，把模型权重的加载成本从用户身上挪走。
   * 失败无所谓：预热只是加速，不能影响服务的可用性。
   */
  /**
   * Read the transcript stored beside a reference clip.
   *
   * The voice-pack layout keeps a `<hash>.json` next to every `<hash>.wav`, and its
   * `transcription` field is exactly the `prompt_text` GPT-SoVITS v3 demands. Warm-up
   * used to post `refText` straight from Config, but nothing ever set that field (it is
   * not even declared in the schema), so every warm-up ran with an empty transcript and
   * failed with `NO_PROMPT_ERROR` — which is why `warmed` never became true and the
   * settings page sat on「模型预热中」forever.
   *
   * @param clip - absolute path of the reference `.wav`.
   */
  async function readSidecarTranscript(clip) {
    if (!clip) return '';
    const sidecar = String(clip).replace(/\.wav$/i, '') + '.json';
    try {
      const raw = await readFile(sidecar, 'utf8');
      const parsed = JSON.parse(raw);
      return typeof parsed?.transcription === 'string' ? parsed.transcription.trim() : '';
    } catch {
      return '';
    }
  }

  function warmUp() {
    if (state.warmed || warmPending) return;
    warmPending = true;
    // The warm-up needs the same reference clip the real synthesis uses; without one
    // there is nothing to warm, so skip instead of failing on a made-up path.
    if (!refAudio) {
      warmPending = false;
      warmError = `未配置参考音频（设置「Fairy 语音包」或环境变量 ${REF_AUDIO_ENV}）`;
      warmedGaveUp = true;
      return;
    }
    // v3 refuses an empty transcript, and the warm-up must succeed for `warmed` to flip.
    void (async () => {
      const transcript = refText || (await readSidecarTranscript(refAudio));
      if (!transcript) {
        warmPending = false;
        warmError = `参考音频缺少台词：${refAudio} 旁边没有可用的 .json`;
        warmedGaveUp = true;
        return;
      }
      const payload = JSON.stringify({
        text: '嗯',
        text_lang: 'zh',
        ref_audio_path: refAudio,
        prompt_text: transcript,
        prompt_lang: 'zh',
        text_split_method: 'cut3',
        batch_size: 1,
        media_type: 'wav',
        streaming_mode: false,
        // 与 speak.js 的 SAMPLE_STEPS 保持一致：预热要代表真实请求，否则「预热好了」
        // 说的是一条这个插件已经不再走的路径。
        sample_steps: 16,
      });
      scheduleWarmAttempt(payload);
    })();
  }

  /** Run the warm-up POST, retrying until WARM_TIMEOUT while the service is `running`. */
  function scheduleWarmAttempt(payload) {
    const deadline = Date.now() + WARM_TIMEOUT;
    const attempt = async () => {
      warmTimer = null;
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), WARM_TIMEOUT);
        const response = await fetch(`${base}/tts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          signal: controller.signal,
        });
        clearTimeout(timer);
        // 读掉 body，确保服务端真的把整段合成跑完（否则模型并未完全加载）。
        await response.arrayBuffer().catch(() => null);
        if (response.ok) {
          state.warmed = true;
          warmPending = false;
          return;
        }
        warmError = `预热返回 ${response.status}`;
      } catch (error) {
        warmError = String(error?.message ?? error).slice(0, 120);
      }
      if (Date.now() < deadline && state.phase === 'running') {
        warmTimer = setTimeout(attempt, 4000);
        return;
      }
      // 到点还没成功：放弃预热但**不要卡住界面**。warmed 保持 false 会让
      // 进度条永远停在 90%，所以这里标记成「放弃」，UI 显示可朗读。
      warmPending = false;
      warmedGaveUp = true;
    };
    warmTimer = setTimeout(attempt, 500);
  }

  /**
   * 从子进程日志里估算加载进度。
   *
   * api_v2.py 启动时会打一堆 tqdm 条和阶段标题，直接给用户看太乱；这里把它们
   * 归成「第几步 / 大概百分之几」，让设置页能显示「模型加载中 60%」而不是干等。
   *
   * 为什么用日志而不是问服务：加载期间它还没监听端口，问不到任何东西。
   * 读不到日志就返回 null，UI 退回原来的「模型加载中」文案，不编数字。
   */
  async function readProgress() {
    let text = '';
    try {
      const info = await stat(childLog);
      // 文件存在但为空（新建的 logDir、或子进程还没写 banner）：没有可解析的内容，
      // 但**不是**错误，继续走下面的时间模型，否则界面又回到「5% + 无文案」。
      // 只有 stat/open 真失败才返回 null。
      /**
       * 这里**不能**在「还没写出新字节」时返回 null。
       *
       * 旧的守卫是 `if (info.size <= logOffset) return null;`，看似合理（没新内容就没
       * 进度可说），实际把整条曲线废掉了：`logOffset` 是 spawn 前记下的长度，所以新进程
       * 还没输出时 `size === logOffset`，正好是**冷启动前 18.2 秒导入静默期**的全部时间。
       * 那 18 秒宿主返回 `progress: null`，界面拿 `?? 5` 兜底，于是进度条停在 5% 且
       * 连标签文字都没有——用户截图里就是「5% + 无文案」，并质问「能不能真的走一走」。
       *
       * 正确做法：没有新内容时把 text 当空串，交给下面的时间模型算出该有的百分比。
       */
      if (info.size > logOffset) {
        // 必须读本次运行的**整个**窗口，不能只读尾部。
        // 实测：冷启动的全部加载标记都写在窗口开头（TTS Config@45B、
        // Loading Text2Semantic@674B、Loading BERT@39968B，窗口总共只有 40,214 字节）。
        // 只读尾部 32 KB 时最后一个采样窗口里一个标记都扫不到。
        // 上限 256 KB 只是防异常日志，正常冷启动只有几十 KB。
        const start = logOffset;
        const end = Math.min(info.size, logOffset + 256 * 1024);
        const handle = await open(childLog, 'r');
        try {
          const buf = Buffer.alloc(Math.max(0, end - start));
          if (buf.length > 0) await handle.read(buf, 0, buf.length, start);
          text = buf.toString('utf8');
        } finally {
          await handle.close();
        }
      }
    } catch {
      return null;
    }
    // 阶段标记：名字必须是这个构建**真的会打印**的字符串，并且按出现顺序推进。
    // 旧表用的是「加载 GPT / 加载 SoVITS / TextBert」，本机一个都不出现（真实串是
    // Loading Text2Semantic weights / Loading VITS pretrained weights / Loading BERT
    // weights），所以这张表从来没命中过，百分比只能靠 tqdm 尾巴瞎猜。
    //
    // 每行的百分比不是「第几个阶段」，而是**这个标记按实测时间该走到轴的哪里**。
    //
    // 实测冷启动逐字节计时（spawn 起算）：
    //   0        spawn
    //   18224    第一个日志字节（torch/librosa/pytorch_lightning 导入，18.2 s 无输出）
    //   26817    Loading Text2Semantic   (+8.6 s)
    //   27695    Loading VITS pretrained (+0.9 s)
    //   29061    Loading LoRA            (+1.4 s)
    //   31247    Loading BERT / CNHuBERT (+2.2 s)
    //   32108    Uvicorn running         (+0.9 s)
    //
    // 轴的上限留到 95（剩下 5 点是 uvicorn 监听 + 预热），所以每行的百分比 =
    // round(该标记的时刻 / 32.1 s * 95)。
    //
    // 为什么不能用「阶段序号」当百分比：整段加载有 7 个阶段，其中 18.2 秒（57%）
    // 全花在第一个标记**之前**。按序号分，前 18 秒只能分到 5 -> 9（4 个点），
    // 用户看到的就是「卡在 5% 一动不动，然后突然跳到 46、56、73」。
    // 按时间分，那 18 秒该占 5 -> 54（49 个点），进度条才真的在走。
    // 第四列 = **从这个标记到下一个标记**的实测间隔（不是从 spawn 起算）。
    // 这两件事必须分开：spawn -> 第一个字节是 18.2 s，而 TTS Config -> Text2Semantic
    // 只有 8.6 s。混用会让条子在 18 秒里慢慢爬完本该 8.6 秒走完的一段。
    // 导入期斜坡的目标时长：实测本机 12.3-18.2 s（文件缓存冷热不同）。
    // 取 13 s 是三种机器速度下的最优折中：冷 18.2 s 最大跳 6 点，本机 12.3 s 跳 7 点，
    // 慢机 30 s 跳 6 点；比它长会让本机出现 2 位数的跳变，比它短会让冷机冻太久。
    const IMPORT_MS = 13000;
    // 从第一个日志字节到 uvicorn 监听（权重的读取与反序列化），机器间差异很小。
    const WEIGHT_MS = 13884;
    const stages = [
      ['TTS Config', 54, '读取配置', 8593],
      ['Loading Text2Semantic weights', 79, '加载 GPT 权重', 878],
      ['Loading VITS pretrained weights', 82, '加载 SoVITS 权重', 1366],
      ['Loading LoRA weights', 86, '加载 LoRA 权重', 2186],
      ['Loading BERT weights', 92, '加载 BERT', 453],
      ['Loading CNHuBERT weights', 94, '加载 CNHuBERT', 408],
      ['Application startup complete', 95, '服务已启动', 900],
      ['Uvicorn running', 95, '服务已启动', 900],
      ['running on', 95, '服务已启动', 900],
    ];
    // 1) 真实标记：命中越靠后，底线越高。命中的下标交给下面的时间模型当**下限**。
    let markerFloor = 0;
    let reached = -1;
    stages.forEach(([needle, pct], index) => {
      if (text.includes(needle) && pct >= markerFloor) {
        markerFloor = pct;
        reached = index;
      }
    });

    // 阶段游标前进时记下时刻，供插值用（同一阶段不重复刷新）。
    if (reached > stageIndex) {
      stageIndex = reached;
      stageAt = Date.now();
    }

    const progress = computeLoadProgress({ stages, reached, now: Date.now(), sinceStart: state.since, stageAt, importMs: IMPORT_MS });
    // 真实标记永远是下限（绝不倒退），总量封顶 99。
    return { percent: Math.max(markerFloor, Math.min(99, progress.percent)), label: progress.label };
  }

  /**
   * 3) 时间模型：按**实测各阶段耗时**做线性插值（纯函数，可独立测试）。
   *
   * 实测冷启动 32.1 秒里，前 **18.2 秒一行日志都没有**（python + torch/librosa/
   * pytorch_lightning 的导入），第一个标记出现时已经过了 57% 的等待。只按标记推进，
   * 进度条那 18 秒就僵在 5%，之后从 10% 直接跳到 25%、再跳到 95% —— 用户说的
   * 「不平滑 / 从 5 直接到 90」正是这个。
   *
   * 做法：把「距离下一个标记还要多久」按实测典型耗时归一化，在本阶段底线与下一阶段
   * 底线之间线性走完。三条硬约束保证它不撒谎：
   *   · 永远不超过 (下一阶段底线 - 1)，绝不宣布还没发生的阶段；
   *   · 真实标记永远是下限，绝不倒退；
   *   · 时间估算偏快时会**停在** nextFloor-1 等真标记，不会自己冲过下一阶段。
   *
   * @param stages - [标记, 底线%, 文案, 实测耗时ms] 列表。
   * @param reached - 已经命中的最高阶段下标；-1 表示还在导入期。
   * @param now - 当前时间戳（毫秒）。
   * @param sinceStart - 本次启动的起始时间戳，0 表示未知。
   * @param stageAt - 到达当前阶段的时刻，0 表示未知。
   * @param importMs - 导入期斜坡的目标时长（不是承诺）：按它把 5% 推到第一段底线之前。
   */
  function computeLoadProgress({ stages, reached, now, sinceStart, stageAt, importMs = 18200 }) {
    const elapsed = sinceStart > 0 ? Math.max(0, now - sinceStart) : 0;
    if (reached < 0) {
      // 导入期：把 5% 爬到 stages[0][1]（= 54），这段真的占掉一半以上的等待。
      //
      // 到点还没出现第一个标记时**不能硬停**：实测导入耗时在 12.3-33 s 之间波动
      // （文件缓存冷热 / 磁盘争用），硬停会让条子在 53% 一动不动二十秒——
      // 用户投诉的「卡住不动」就立刻回来了。改成渐近蠕动：目标时长内走完 86% 的距离，
      // 剩下的按指数慢慢逼近上限，永远在动，但绝不跨过第一阶段底线（54）。
      const total = importMs > 0 ? importMs : 13000;
      const ceiling = Math.max(5, stages[0][1] - 1);
      const span = Math.max(0, stages[0][1] - 5);
      const RAMP_SHARE = 0.86;
      const ramp = total > 0 ? Math.min(1, elapsed / total) * RAMP_SHARE : RAMP_SHARE;
      const overtime = Math.max(0, elapsed - total);
      const creep = (1 - RAMP_SHARE) * (1 - Math.exp(-overtime / 6000));
      const ratio = Math.min(1, ramp + creep);
      const percent = Math.round(5 + span * ratio);
      const secs = Math.round(elapsed / 1000);
      return {
        percent: Math.min(ceiling, Math.max(5, percent)),
        label: overtime > 1000
          ? `正在载入运行环境（比预期慢，${secs} 秒）`
          : `正在载入运行环境（${secs} 秒）`,
      };
    }
    // 阶段内插值：本阶段底线 → 下一阶段底线。
    //
    // 和导入期同一个问题：实测耗时只是**典型值**，磁盘争用时同一段可以慢 7 倍
    // （实测 0.878 s 的阶段跑成 6.3 s）。线性插值到 1 就顶在上限不动，看起来又是卡住。
    // 同样改成「先走 86%，剩下的按指数蠕动」，永远在动、但绝不跨过下一阶段的底线。
    const fromPct = stages[reached][1];
    const toPct = reached + 1 < stages.length ? stages[reached + 1][1] : 99;
    const span = toPct - fromPct;
    const expected = stages[reached][3] || 0;
    const dwell = stageAt > 0 ? Math.max(0, now - stageAt) : 0;
    // 上限压在下一阶段之前一位；已经到最后一个阶段就直接给 toPct。
    const cap = span > 0 ? toPct - 1 : toPct;
    const room = Math.max(0, cap - fromPct);
    const RAMP = 0.86;
    const ramp = expected > 0 ? Math.min(1, dwell / expected) * RAMP : RAMP;
    const overtime = Math.max(0, dwell - expected);
    const creep = (1 - RAMP) * (1 - Math.exp(-overtime / 4000));
    const ratio = Math.min(1, ramp + creep);
    let percent = Math.round(fromPct + room * ratio);
    percent = Math.min(cap, Math.max(fromPct, percent));
    // 标签里带秒数：阶段耗时可能比实测慢很多倍，条子到上限就只能在原地等（不能抢跑
    // 下一阶段），但「正在动的数字」能让用户分清「在等」和「死了」。
    const secs = Math.round(elapsed / 1000);
    return {
      percent: Math.max(fromPct, Math.min(99, percent)),
      label: `加载中（${stages[reached][2]}，${secs} 秒）`,
    };
  }

  function clearPoll() {
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = null;
  }

  /**
   * Poll until the service answers. The model load takes 30-60s and there is no
   * event to subscribe to, so polling is the only honest signal; we stop early on
   * timeout rather than leaving the UI in `starting` forever.
   */
  function startPolling() {
    clearPoll();
    readyDeadline = Date.now() + READY_TIMEOUT;
    const tick = async () => {
      pollTimer = null;
      const ok = await probeReady();
      if (ok) {
        state.ready = true;
        state.phase = 'running';
        state.detail = '服务已就绪';
        state.since = Date.now();
        warmUp();
        return;
      }
      if (state.phase !== 'starting' && state.phase !== 'running') return;
      if (Date.now() > readyDeadline) {
        state.phase = 'error';
        state.ready = false;
        state.detail = `等待服务就绪超时（${Math.round(READY_TIMEOUT / 1000)} 秒）。详见 ${logFile}`;
        return;
      }
      pollTimer = setTimeout(tick, READY_POLL_MS);
    };
    pollTimer = setTimeout(tick, READY_POLL_MS);
  }

  /**
   * 随 DSH 启动自动拉起语音服务。
   *
   * 语义与用户手动点开关**完全一致**：直接调用 start()，因此接管遗留进程、
   * 记录 logOffset、启动轮询、预热都一样，设置页的进度条无需任何改动就能
   * 显示自动启动的过程。
   *
   * 失败不抛：apply() 里任何 throw 都会被外层 catch 吞成一条诊断日志，
   * 用户看不到原因。这里改成写进 state.detail，让设置页能显示出来。
   */
  async function autoStart() {
    if (autoStarted) return { ok: true, skipped: true, detail: '本次已自动启动过' };
    autoStarted = true;
    try {
      // 端口上已经有服务（上次遗留或用户手动开的）：接管，不重复 spawn。
      return await start();
    } catch (error) {
      state.phase = 'error';
      state.detail = `自动启动失败：${String(error?.message ?? error).slice(0, 200)}`;
      return { ok: false, phase: state.phase, detail: state.detail };
    }
  }

  async function start() {
    if (state.phase === 'starting' || state.phase === 'running') {
      return { ok: true, phase: state.phase, pid: state.pid, ready: state.ready, detail: '服务已在运行' };
    }
    // Someone (or a previous DSH session) may already own the port; adopt it
    // instead of spawning a second copy that would fail to bind.
    if (await probeReady(1200)) {
      // Try to recognise the owner as our own orphaned api_v2 (see findOwnedPid).
      // When recognised, record its pid so stop()/restart() can act on it; otherwise
      // it stays 0 and both keep the honest "外部启动" refusal.
      const owned = await findOwnedPid(port);
      state.phase = 'running';
      state.ready = true;
      state.pid = owned;
      // 接管的实例不经过 spawn，不重置起点就会读到上一轮遗留的进度。
      logOffset = (await stat(childLog).catch(() => null))?.size ?? 0;
      state.detail = owned ? '服务已就绪（接管了上次遗留的进程）' : '服务已就绪（由外部启动）';
      state.since = Date.now();
      warmUp();
      return { ok: true, phase: state.phase, pid: owned, ready: true, detail: state.detail };
    }
    try {
      await mkdir(logDir, { recursive: true });
    } catch {
      /* log directory is best-effort; a failure must not block the launch */
    }
    // Refuse a launch that cannot work, with a message naming the actual field. The old
    // code spawned whatever strings Config held and reported a raw ENOENT.
    const missing = [];

    if (!script) missing.push('TTS 启动脚本');
    else if (!isAbsolute(script)) missing.push('TTS 启动脚本必须是绝对路径');
    if (!python) missing.push('Python 解释器');
    else if (!isAbsolute(python)) missing.push('Python 解释器必须是绝对路径');
    if (missing.length > 0) {
      state.phase = 'error';
      state.detail = `语音服务未配置：${missing.join('、')}（设置 → HDD 设置 → Fairy 语音包 → 语音服务）`;
      return { ok: false, phase: state.phase, detail: state.detail };
    }
    // Both must exist before spawning: a mistyped path otherwise surfaces as a child that
    // exits instantly, which reads to the user as "启动没反应".
    for (const [label, target] of [['TTS 启动脚本', script], ['Python 解释器', python]]) {
      try {
        const info = await stat(target);
        if (!info.isFile()) throw new Error('not a file');
      } catch {
        state.phase = 'error';
        state.detail = `${label}不存在或不是文件：${target}`;
        return { ok: false, phase: state.phase, detail: state.detail };
      }
    }
    // spawn() accepts a real fd, not a lazy fs.WriteStream (its fd is null until
    // opened), so open the log file synchronously and hand the descriptor over.
    let logFd = null;
    try {
      logFd = openSync(logFile, 'a');
    } catch {
      logFd = null;
    }
    // 记录本次启动在日志里的起点，readProgress() 只解析这之后写的内容。
    logOffset = (await stat(childLog).catch(() => null))?.size ?? 0;
    try {
      // pythonw + windowsHide: no console window at all. cwd is the script's own folder so
      // relative imports inside it resolve; a hardcoded drive only worked on one machine.
      child = spawn(python, [script], {
        cwd: cwd || undefined,
        windowsHide: true,
        detached: false,
        stdio: ['ignore', logFd ?? 'ignore', logFd ?? 'ignore'],
      });
    } catch (error) {
      state.phase = 'error';
      state.detail = String(error?.message ?? error).slice(0, 200);
      return { ok: false, phase: state.phase, detail: state.detail };
    } finally {
      // The child inherited its own copy of the descriptor.
      if (logFd !== null) try { closeSync(logFd); } catch { /* ignore */ }
    }
    state.phase = 'starting';
    state.pid = child.pid || 0;
    state.detail = '模型加载中，通常需要 30-60 秒';
    state.since = Date.now();
    stageIndex = -1;
    stageAt = 0;
    child.on('error', (error) => {
      state.phase = 'error';
      state.ready = false;
      state.detail = String(error?.message ?? error).slice(0, 200);
    });
    child.on('exit', (code, signal) => {
      child = null;
      // A user-requested stop already set `stopping`; anything else is a crash.
      if (state.phase === 'stopping') {
        state.phase = 'stopped';
        state.ready = false;
        state.detail = '服务已停止';
      } else if (state.phase !== 'stopped') {
        state.phase = 'error';
        state.ready = false;
        state.detail = `服务进程退出（code ${code ?? '?'}${signal ? ` / ${signal}` : ''}）。详见 ${logFile}`;
      }
      state.pid = 0;
    });
    startPolling();
    return { ok: true, phase: state.phase, pid: state.pid, ready: false, detail: state.detail };
  }

  async function stop() {
    clearPoll();
    // Same recognition as restart(): an orphaned api_v2 of ours is stoppable. Without
    // this the on/off switch was a no-op against a service that was visibly running.
    if (!state.pid && state.phase === 'running') {
      state.pid = await findOwnedPid(port);
    }
    if (!state.pid) {
      // We did not spawn it, so we must not kill a process we do not own.
      // If an adopted service is still reachable, it is still RUNNING: flipping the
      // phase to `stopped` here would make the switch flicker back on the next poll.
      if (await probeReady(900)) {
        state.phase = 'running';
        state.ready = true;
        state.detail = `端口 ${port} 上的语音服务不是本页启动的，无法停止；请用启动它的终端关闭，或改设置里的端口。`;
        return { ok: false, phase: state.phase, detail: state.detail };
      }
      state.phase = 'stopped';
      state.ready = false;
      state.detail = '服务未在运行';
      return { ok: true, phase: state.phase, detail: state.detail };
    }
    const pid = state.pid;
    state.phase = 'stopping';
    state.ready = false;
    state.warmed = false;
    if (warmTimer) {
      clearTimeout(warmTimer);
      warmTimer = null;
    }
    // 停止会释放显存；下次启动必须重新预热，所以三个标记一起复位。
    warmPending = false;
    warmedGaveUp = false;
    warmError = '';
    state.detail = '正在停止…';
    await killTree(pid);
    // Give the exit handler a moment; then force the state regardless, because a
    // hung process must not leave the UI stuck on "正在停止".
    if (stopTimer) clearTimeout(stopTimer);
    stopTimer = setTimeout(() => {
      stopTimer = null;
      if (state.phase === 'stopping') {
        state.phase = 'stopped';
        state.ready = false;
        state.detail = '服务已停止';
        state.pid = 0;
      }
    }, 2500);
    return { ok: true, phase: 'stopping', detail: state.detail };
  }

  async function status() {
    // Reconcile with reality: an idle state with a live port means someone else
    // started it, and a `running` state with a dead port means it crashed.
    if (state.phase === 'stopped') {
      if (await probeReady(900)) {
        state.phase = 'running';
        state.ready = true;
        // Recognise our own orphaned api_v2 so stop/restart are not dead buttons.
        state.pid = await findOwnedPid(port);
        state.detail = state.pid
          ? '服务已就绪（接管了上次遗留的进程）'
          : '服务已就绪（由外部启动）';
        state.since = Date.now();
        // 收养外部实例时也要预热：否则 warmed 永远是 false，
        // 进度条会一直挂着「加载中」，用户看到的就是「一直加载不完」。
        warmUp();
      }
    } else if (state.phase === 'running' && !state.ready) {
      state.ready = await probeReady(900);
      if (state.ready) {
        if (!state.pid) state.pid = await findOwnedPid(port);
        warmUp();
      }
    } else if (state.phase === 'running' && state.ready) {
      /**
       * 已就绪也要复查：否则服务在后台死掉（崩溃、被任务管理器结束、显存 OOM、
       * 或被上一次「重新加载」杀掉）之后，页面会一直停在「服务已就绪，可以朗读了」，
       * 用户点朗读没声音却看不到任何异常——又一个「摆设」。
       *
       * 但复查必须能分清「忙」和「死」。api_v2 把整段推理跑在请求处理函数里，单线程，
       * 合成期间连 GET 都答不上来（实测空闲 4-38 ms，合成中 >8 s）。旧的 900 ms 布尔
       * 探测因此把**活着并且在干活**的服务判成已停止：实测 28/28 次 status() 都判错。
       * 每判错一次还会清掉预热标记，下一轮收养又排一次预热，让它更忙——自激振荡。
       */
      const health = await probeHealth(1500);
      // busy 明确是「活着」；只有连接被拒才可能是死。
      if (health === PROBE_DEAD) {
        // 连接被拒也可能只是端口刚关、进程还没完全退。再用 pid 复核一次：
        // 进程还在就只报「无响应」，绝不改 phase、绝不清预热标记。
        if (isAlive(state.pid)) {
          state.detail = '服务进程还在，但暂时没有响应（可能正在忙）';
        } else {
          state.ready = false;
          state.warmed = false;
          warmedGaveUp = false;
          warmPending = false;
          state.pid = 0;
          state.phase = 'stopped';
          state.detail = '服务已停止';
          return {
            ok: true,
            phase: state.phase,
            pid: 0,
            ready: false,
            warmed: false,
            progress: null,
            detail: state.detail,
            log: logFile,
            port,
          };
        }
      }
    }
    // running 但还没预热、也没有在预热：补一次（宿主刚重启时状态是全新的）。
    // 必须连 warmedGaveUp 一起判：预热放弃后 warmPending 已回落成 false、warmed 仍是
    // false，只判这两个条件会让**每一次 status() 轮询都重新排一次预热**。日志实证：
    // 有一个实例被排了 9 次预热，每次都让单线程服务更忙，探测更容易超时——自激振荡。
    if (state.phase === 'running' && state.ready && !state.warmed && !warmPending && !warmedGaveUp) {
      warmUp();
    }
    // 加载进度只在「HTTP 还没起来」时读，稳定运行/预热期间都不碰磁盘。
    // 旧实现把「running 但还没预热完」也当加载中，于是进度条读的是日志尾部的旧 tqdm
    // 数据（永远 90%），服务明明已经能朗读，界面却一直像卡在加载 —— 「加载这么慢」的来源。
    const warmedDone = state.warmed || warmedGaveUp;
    const loading = state.phase === 'starting';
    const progress = loading ? await readProgress() : null;
    return {
      ok: true,
      phase: state.phase,
      pid: state.pid,
      ready: state.ready,
      // 就绪 ≠ 可秒出。warmed 之前第一条合成还要等模型进显存（实测约 60 秒）。
      // 预热失败/超时也会给 true：模型没热起来不该让界面永远转圈。
      warmed: warmedDone,
      warmedError: warmError || undefined,
      progress,
      // 界面上的「已等待 N 秒」靠它：没有它，加载中就是一串静止不动的固定文案。
      since: state.since,
      detail: state.detail,
      log: logFile,
      port,
    };
  }

  function dispose() {
    clearPoll();
    // Timers created outside the poll loop used to survive dispose and keep fetching
    // 127.0.0.1 after the plugin was unloaded. Clear every one of them.
    if (warmTimer) {
      clearTimeout(warmTimer);
      warmTimer = null;
    }
    if (stopTimer) {
      clearTimeout(stopTimer);
      stopTimer = null;
    }
    warmPending = false;
    // Never kill on dispose: the host may reload while the user is still talking
    // to Fairy. Stopping is an explicit user action, not a side effect of a reload.
    child = null;
  }

  /**
   * 先停再启。
   *
   * 给「服务卡住 / 显存没释放 / 状态错乱」这类情况兜底：用户不用去关 DSH，
   * 点一下就把整个进程链重建。收养来的外部实例也照样停不掉——那种情况会
   * 明确返回「本页无法停止」，提示用户去关掉启动它的终端。
   */
  async function restart() {
    // Last chance to recognise our own orphan before deciding we cannot act on it:
    // a DSH restart between the last status() poll and this click would otherwise
    // make the button do nothing at all.
    if (!state.pid && state.phase === 'running') {
      state.pid = await findOwnedPid(port);
      if (state.pid) {
        state.detail = '服务已就绪（接管了上次遗留的进程）';
      }
    }
    const wasExternal = state.phase === 'running' && !state.pid;
    if (wasExternal) {
      await stop();
      // 真的停不掉（还活着、又不是我们的）才拒绝。
      if (!state.pid && (await probeReady(600))) {
        state.phase = 'running';
        state.ready = true;
        state.detail = `端口 ${port} 上的语音服务不是本页启动的，无法重启；请用启动它的终端关闭，或改设置里的端口。`;
        return { ok: false, phase: state.phase, detail: state.detail };
      }
      // 已经不在运行了：不 return，继续往下走 start()。
      // 否则「重新加载」在服务已死的情况下只做了停止，用户看到的还是没反应。
    } else {
      await stop();
    }
    // 等端口真正释放：taskkill 是异步生效的，立刻 start 会撞上「端口被占」。
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      if (!(await probeReady(400))) break;
      await new Promise((r) => setTimeout(r, 400));
    }
    state.phase = 'stopped';
    state.ready = false;
    state.warmed = false;
    warmPending = false;
    warmedGaveUp = false;
    return start();
  }

  return { start, stop, restart, status, dispose, autoStart, ROUTE };
}

export function apply(ctx, config = {}) {
  const service = createTtsService(config);
  ctx.inject(['webServer'], (scoped) => {
    const server = scoped.webServer;
    scoped.effect(() => server.register({
      kind: 'prefix',
      path: ROUTE,
      handler: async (req, res) => {
        if (!allowLoopback(req, res, optionalConnection(scoped))) return;
        const url = new URL(String(req.url ?? '/'), 'http://127.0.0.1');
        const tail = url.pathname.slice(ROUTE.length) || '/';
        const method = String(req.method ?? 'GET').toUpperCase();
        try {
          if (tail === '/status') return sendJson(res, 200, await service.status());
          // The POST routes take no parameters; the body is drained only so a client that
          // sends one does not leave the socket half-read. An oversized body is the one
          // case worth distinguishing, because it is a client bug, not a server fault.
          const drain = async () => {
            try {
              await readBody(req);
              return true;
            } catch {
              sendJson(res, 413, { ok: false, error: '请求体过大' });
              return false;
            }
          };
          if ((tail === '/start' || tail === '/stop' || tail === '/restart') && method === 'POST') {
            if (!(await drain())) return undefined;
            if (tail === '/start') return sendJson(res, 200, await service.start());
            if (tail === '/stop') return sendJson(res, 200, await service.stop());
            return sendJson(res, 200, await service.restart());
          }
          return sendJson(res, 404, { ok: false, error: 'unknown-route' });
        } catch (error) {
          return sendJson(res, 500, { ok: false, error: String(error?.message ?? error).slice(0, 200) });
        }
      },
    }), 'dsh-fairy-tts: route');
    scoped.effect(() => () => service.dispose(), 'dsh-fairy-tts: dispose');
  });
  // ── 随 DSH 启动自动拉起 ──
  // 放在 inject 之外：autoStart() 只依赖 service 自身，不依赖 webServer 是否就位；
  // 早一点开始加载就早一点能用。路由还没注册不影响 spawn 进程。
  //
  // 受 ttsAutoStart 开关与语音包总开关共同约束（后者是设置页里整行的置灰条件，
  // 语音包关着时朗读链路是停的，拉起 TTS 只会白占显存）。
  // 用 setImmediate 让 apply() 先返回：自动启动的 spawn 若在 apply 内同步跑完，
  // 会拖慢插件加载，且失败时的异常路径更难观察。
  if (deref(config.autoStart) === true && deref(config.voicePackEnabled) === true) {
    setImmediate(() => {
      void service.autoStart().catch(() => {
        /* autoStart 自己已把失败写进 state.detail，这里只兜住 promise */
      });
    });
  }
  return service;
}

export const TTS_ROUTE = ROUTE;
