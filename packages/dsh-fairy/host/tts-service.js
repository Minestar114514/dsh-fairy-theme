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
import { mkdir, stat, open } from 'node:fs/promises';
import { dirname, isAbsolute, join } from 'node:path';
import { allowLocal } from './guard.js';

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

const allowLoopback = (req, res) => allowLocal(req, res, sendJson);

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

/**
 * Coerce one config value to a non-empty string, or fall back.
 *
 * Needed because schemastery (3.18.5) hands a *boxed* default back for
 * `z.string().default('')` — the value arrives as `{}`, so a plain `String(v)`
 * would yield the literal "[object Object]" and put the log file in a
 * directory named that. Anything that is not a usable string falls back.
 */
function toPath(value, fallback) {
  if (typeof value === 'string') return value.trim() || fallback;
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
  const port = Number(config.port) > 0 ? Number(config.port) : 9880;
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
  /** 预热超时后放弃：UI 不再显示进度条，按「可以朗读」处理。 */
  let warmedGaveUp = false;
  const WARM_TIMEOUT = 150_000;

  /**
   * Is GPT-SoVITS already listening on the port?
   *
   * Used to adopt an externally started service instead of spawning a second copy that
   * cannot bind. The old test was `status < 500`, so ANY HTTP server on the port — a dev
   * server, a proxy, an unrelated app — was adopted, `pid` stayed 0, and the plugin then
   * reported "running" while every synthesis failed. The user was left with no voice and
   * no error. Adoption now requires the OpenAPI document to look like GPT-SoVITS.
   */
  async function probeReady(timeout = 2500) {
    try {
      const response = await fetch(`${base}/docs`, {
        method: 'GET',
        signal: AbortSignal.timeout(timeout),
      });
      if (response.status >= 500) return false;
      // Must look like GPT-SoVITS's OpenAPI document: either it names the project, or it
      // documents the /tts path. Anything else on this port is not ours to adopt.
      const text = await response.text().catch(() => '');
      return /gpt[-_ ]?sovits/i.test(text) || /"\/tts"/.test(text);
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
  function warmUp() {
    if (state.warmed || warmPending) return;
    warmPending = true;
    // The warm-up needs the same reference clip the real synthesis uses; without one
    // there is nothing to warm, so skip instead of failing on a made-up path.
    if (!refAudio) {
      warmPending = false;
      warmError = `未配置参考音频（设置「朗读回复」或环境变量 ${REF_AUDIO_ENV}）`;
      warmedGaveUp = true;
      return;
    }
    const payload = JSON.stringify({
      text: '嗯',
      text_lang: 'zh',
      ref_audio_path: refAudio,
      prompt_text: refText,
      prompt_lang: 'zh',
      text_split_method: 'cut3',
      batch_size: 1,
      media_type: 'wav',
      streaming_mode: false,
    });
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
    let text;
    try {
      const info = await stat(childLog);
      if (!info.size) return null;
      // 只读尾部 32KB：日志会被 tqdm 反复刷新，前面几万行没用。
      const start = Math.max(0, info.size - 32768);
      const handle = await open(childLog, 'r');
      try {
        const buf = Buffer.alloc(info.size - start);
        await handle.read(buf, 0, buf.length, start);
        text = buf.toString('utf8');
      } finally {
        await handle.close();
      }
    } catch {
      return null;
    }
    // 阶段标记（按出现顺序推进）。命中越靠后，进度越高。
    const stages = [
      ['加载 GPT', 10],
      ['加载 SoVITS', 20],
      ['Loading', 20],
      ['TextBert', 35],
      ['预测语义', 55],
      ['合成音频', 75],
      ['Uvicorn running', 95],
      ['running on', 95],
    ];
    let percent = 5;
    let label = '启动中';
    for (const [needle, pct] of stages) {
      if (text.includes(needle) && pct >= percent) {
        percent = pct;
        label = needle === 'Uvicorn running' || needle === 'running on'
          ? '服务已启动'
          : `加载中（${needle}）`;
      }
    }
    // tqdm 的百分比条：形如 " 42%|████▏ "，取所有出现过的最大值。
    const matches = [...text.matchAll(/(\d{1,3})%\|/g)];
    if (matches.length) {
      const maxPct = Math.min(99, Math.max(...matches.map((m) => Number(m[1]))));
      // 把 tqdm 的 0-100 压到当前阶段的区间里，避免「第一步 100%」就显示 100%。
      const floor = percent;
      const scaled = Math.min(95, floor + Math.round((maxPct / 100) * 15));
      if (scaled > percent) percent = scaled;
    }
    return { percent: Math.min(99, percent), label };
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

  async function start() {
    if (state.phase === 'starting' || state.phase === 'running') {
      return { ok: true, phase: state.phase, pid: state.pid, ready: state.ready, detail: '服务已在运行' };
    }
    // Someone (or a previous DSH session) may already own the port; adopt it
    // instead of spawning a second copy that would fail to bind.
    if (await probeReady(1200)) {
      state.phase = 'running';
      state.ready = true;
      state.pid = 0;
      state.detail = '服务已就绪（由外部启动）';
      state.since = Date.now();
      warmUp();
      return { ok: true, phase: state.phase, pid: 0, ready: true, detail: state.detail };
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
      state.detail = `语音服务未配置：${missing.join('、')}（设置 → Fairy 朗读回复 → 语音服务）`;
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
    if (!state.pid) {
      // We did not spawn it, so we must not kill a process we do not own.
      // If an adopted service is still reachable, it is still RUNNING: flipping the
      // phase to `stopped` here would make the switch flicker back on the next poll.
      if (await probeReady(900)) {
        state.phase = 'running';
        state.ready = true;
        state.detail = '这是外部启动的服务，本页无法停止；请用启动它的终端关闭。';
        return { ok: true, phase: state.phase, detail: state.detail };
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
        state.detail = '服务已就绪（由外部启动）';
        state.since = Date.now();
        // 收养外部实例时也要预热：否则 warmed 永远是 false，
        // 进度条会一直挂着「加载中」，用户看到的就是「一直加载不完」。
        warmUp();
      }
    } else if (state.phase === 'running' && !state.ready) {
      state.ready = await probeReady(900);
      if (state.ready) warmUp();
    }
    // running 但还没预热、也没有在预热：补一次（宿主刚重启时状态是全新的）。
    if (state.phase === 'running' && state.ready && !state.warmed && !warmPending) {
      warmUp();
    }
    // 加载进度只在「启动中 / 启动了但还没预热完」时读；稳定运行时不碰磁盘。
    // 预热放弃后也算「加载结束」，否则进度条会永远停在 90% 上。
    const warmedDone = state.warmed || warmedGaveUp;
    const loading = state.phase === 'starting' || (state.phase === 'running' && !warmedDone);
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
    const wasExternal = state.phase === 'running' && !state.pid;
    if (wasExternal) {
      // 外部实例我们没权限杀；但可以重置本地状态，让它重新探测。
      const stopped = await stop();
      if (!state.pid && (await probeReady(600))) {
        state.phase = 'running';
        state.ready = true;
        state.detail = '这是外部启动的服务，本页无法重启；请用启动它的终端关闭后再开启。';
        return { ok: false, phase: state.phase, detail: state.detail };
      }
      return stopped;
    }
    await stop();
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

  return { start, stop, restart, status, dispose, ROUTE };
}

export function apply(ctx, config = {}) {
  const service = createTtsService(config);
  ctx.inject(['webServer'], (scoped) => {
    const server = scoped.webServer;
    scoped.effect(() => server.register({
      kind: 'prefix',
      path: ROUTE,
      handler: async (req, res) => {
        if (!allowLoopback(req, res)) return;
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
  return service;
}

export const TTS_ROUTE = ROUTE;
