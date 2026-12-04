/**
 * dsh-fairy-speak — host half of the "read assistant replies aloud" feature.
 *
 * Why this exists
 * ---------------
 * The renderer cannot call the local GPT-SoVITS HTTP service directly: the page
 * runs on 127.0.0.1:<dsh port> while the TTS service listens on another port,
 * so a cross-origin `fetch` would need CORS on a server we do not control.
 * We therefore proxy through the Harness web server, which is same-origin as
 * the page, and cache the resulting audio on disk so repeat playback is free.
 *
 *   GET  /dsh-fairy-speak/health
 *       → { ok, service, reachable, voices? } — is the TTS service up?
 *
 *   POST /dsh-fairy-speak/tts   { text, lang?, voice?, speed? }
 *       → audio bytes (wav). Repeat calls for the same text hit the disk cache.
 *
 *   GET  /dsh-fairy-speak/audio?key=<cacheKey>
 *       → cached audio bytes (Range supported) for the renderer's <audio>.
 *
 * Security: loopback only. The TTS base URL is validated to be loopback, so this
 * route can never be used to reach an arbitrary host.
 *
 * @module dsh-fairy-speak
 */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { allowLocal, guardStream, optionalConnection } from './guard.js';

const ROUTE = '/dsh-fairy-speak';
const DEFAULT_SERVICE = 'http://127.0.0.1:9880';
/**
 * GPT-SoVITS 需要一段参考音频来定音色；`ref_audio_path` 在它的接口里是必填项，
 * 缺省会导致 400。
 *
 * 这里**故意不给默认值**：以前的默认值是开发者本机的 `F:\FairyVoice\...`，那个路径
 * 会随包发给所有人，陌生人点「启动语音服务」只会看到一句找不到文件的报错。现在必须由
 * 用户通过 `FAIRY_REF_AUDIO` 环境变量或设置里的参考音频字段提供；都没给时合成会返回
 * 一条能看懂的提示，而不是一个指向别人机器的绝对路径。
 */
const REF_AUDIO_ENV = 'FAIRY_REF_AUDIO';
const REF_TEXT_ENV = 'FAIRY_REF_TEXT';
/** Wongyong-style guard: refuse absurd payloads before they reach the TTS model. */
const MAX_TEXT = 2000;
/**
 * VITS diffusion sampling steps (GPT-SoVITS defaults to 32).
 *
 * Measured on this machine 2026-11-28 (RTX 4060 Laptop, 19-char line, 12 interleaved
 * rounds, /stream first-audio): 32 -> 4718 ms median, 16 -> 3284 ms, 8 -> 2445 ms,
 * 4 -> 2161 ms. The saving is big, so the only question is how low we can go without
 * changing the voice.
 *
 * Objective spectral comparison, same sentence at each step count (4 clips each; mean
 * spectral centroid and energy above 4 kHz, both relative to 32 steps):
 *   steps 32 : centroid 100.0%  HF 100.0%
 *   steps 16 : centroid 101.5%  HF 101.7%   <- indistinguishable, same duration
 *   steps  8 : centroid  98.8%  HF  92.3%   <- starts losing high frequencies
 *   steps  4 : centroid  92.6%  HF  65.1%   <- audibly muffled
 * A whisper CER check does NOT catch this: 32 steps also mis-transcribed 1 of 4 clips,
 * so the character error rate is dominated by the ASR pass, not by the synthesis. The
 * spectrum is what shows the loss.
 *
 * 16 is the floor: half the sampling cost with no measurable change. Keep the warm-up in
 * sync with this value, or it stops representing a real request.
 */
const SAMPLE_STEPS = 16;
const CACHE_DIR = join(process.env.FAIRY_SPEAK_CACHE || join(process.env.USERPROFILE || '.', '.dsh', 'state', 'fairy-speak-cache'));

const sendJson = (res, status, body) => {
  if (res.writableEnded || res.destroyed) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
};

/**
 * Read a Schemastery volatile reference, or return the value unchanged.
 *
 * Every field in this plugin's Config is `.volatile()`, and Schemastery hands a
 * volatile field back as a **reference object** (`{ get, set }`) rather than the
 * declared value. So `config.refAudio` is an object, not a string, and a
 * `typeof === 'string'` test on it is always false — the timbre clip would be
 * dropped without any error. The primary unwrap happens in lib/index.js; this is
 * defence in depth for a direct `apply(ctx, rawConfig)` call.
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
 * Last-resort reference clip from the Host config (`speakRefAudio`), set by apply().
 * Kept module-level so the request handlers, which are created inside `apply`, can read
 * it without threading it through every call.
 */
let configRefAudio = '';

/**
 * Resolve the reference clip.
 *
 * Precedence: an explicit per-request value, then FAIRY_REF_AUDIO, then the Host config
 * field (`speakRefAudio`). There is deliberately NO built-in default: the old one was a
 * developer-machine `F:\FairyVoice\...` path that shipped to every user and failed on
 * their machine.
 *
 * @param payload - the decoded request body or query payload.
 * @returns `{ value }` or `{ error }` for a 400.
 */
function resolveRefAudio(payload) {
  const value = String(payload?.refAudio ?? process.env[REF_AUDIO_ENV] ?? configRefAudio ?? '').trim();
  if (!value) return { error: `未配置参考音频：请在设置「Fairy 语音包」里填入参考音频的绝对路径，或设置环境变量 ${REF_AUDIO_ENV}` };
  return { value };
}

/**
 * Read the transcript that belongs to a reference clip.
 *
 * GPT-SoVITS v3 **refuses to synthesise without `prompt_text`** — it raises
 * `NO_PROMPT_ERROR: prompt_text cannot be empty when using SoVITS_V3`. Worse, in
 * streaming mode it answers HTTP 200 with a zero-length body, so the failure
 * never surfaces as an error code; the browser just reports
 * "The element has no supported sources."
 *
 * This plugin used to carry one hardcoded sentence
 * (`主人，我等待着您从洗手间王者归来。`). That was removed because a default
 * pointing at a developer-machine clip must not ship — but the transcript was
 * deleted along with it, and no other source ever supplied one, so every
 * synthesis after that commit failed.
 *
 * It does not have to be supplied at all: the voice-pack layout stores the
 * transcript in a sidecar JSON next to each clip. Reading it means the timbre
 * clip and its transcript can never drift apart, and switching clips needs no
 * extra configuration.
 *
 * @param refAudioPath - absolute path of the `.wav` the clip came from.
 * @returns the transcription, or '' when there is no usable sidecar.
 */
async function readSidecarTranscript(refAudioPath) {
  if (!refAudioPath) return '';
  const sidecar = String(refAudioPath).replace(/\.wav$/i, '') + '.json';
  try {
    const raw = await readFile(sidecar, 'utf8');
    const parsed = JSON.parse(raw);
    return typeof parsed?.transcription === 'string' ? parsed.transcription.trim() : '';
  } catch {
    // A missing/corrupt sidecar is not an error here: the caller decides what to
    // do about an empty transcript, and it has a better message than this layer.
    return '';
  }
}

/**
 * Resolve the transcript: explicit per-request value, then FAIRY_REF_TEXT, then
 * the sidecar JSON beside the clip.
 *
 * @param payload - the decoded request body or query payload.
 * @param refAudioPath - the clip `resolveRefAudio` already picked.
 */
async function resolveRefText(payload, refAudioPath) {
  const explicit = String(payload?.promptText ?? process.env[REF_TEXT_ENV] ?? '').trim();
  if (explicit) return explicit;
  return readSidecarTranscript(refAudioPath);
}

const allowLoopback = (req, res, connection) => allowLocal(req, res, sendJson, connection);

/** Only a loopback TTS endpoint is acceptable; anything else is a misconfiguration we refuse to proxy. */
function normalizeService(raw) {
  // An empty/unset value means "use the built-in default". Anything else must be a valid
  // loopback URL — and every error echoes the offending value, because a bare
  // "不是合法 URL" next to a box that visibly holds a good URL is unfalsifiable:
  // it cannot tell you whether the setting is wrong or the plumbing is.
  // schemastery hands back `{}` (not '' / null) for `z.string().default(x).volatile()`
  // when the key is never set, and `String({})` is the truthy "[object Object]" — which
  // used to be fed straight into `new URL()` and failed every request. Only a real
  // non-empty string may count as configured.
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return { base: DEFAULT_SERVICE };
  let url;
  try {
    url = new URL(value);
  } catch {
    return { error: `朗读服务地址不是合法 URL：${value.slice(0, 80)}` };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { error: `朗读服务地址必须是 http(s)：${value.slice(0, 80)}` };
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const loopback = host === '127.0.0.1' || host === 'localhost' || host === '::1';
  if (!loopback) return { error: '朗读服务必须在本机回环地址，例如 http://127.0.0.1:9880' };
  return { base: `${url.protocol}//${url.host}` };
}

function cacheKeyFor({ text, lang, voice, speed }) {
  const hash = createHash('sha1');
  hash.update([text, lang || 'zh', voice || '', String(speed ?? '')].join('\u0000'));
  return hash.digest('hex');
}

async function readBody(req, limit = 64 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('请求体过大');
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Error('请求体不是合法 JSON');
  }
}

/**
 * 多音字读音修正。
 *
 * 这套 GPT-SoVITS 的文本前端是 pypinyin + jieba。仓库里带了 g2pw 模型，
 * 但 chinese.py 的 _g2p 并没调用它，所以读音全靠 pypinyin 的词表。
 *
 * 实测（2026-11-25，用 gsv 环境跑 pypinyin 逐个验证）：
 *   ✅ 读对的：银行 hang2 / 行业 hang2 / 重新 chong2 / 长大 zhang3 /
 *             觉得 jue2 / 还是 hai2 / 空调 tiao2 / 处理 chu3 / 了解 liao3
 *   ❌ 读错的：都会 → du1 hui4（应 dōu huì）
 *              睡不着 → shui4 bu4 zhe5（应 zháo）
 *
 * 所以这里只放**实测确认读错**的词。早先版本凭印象塞了 50 多个词，
 * 反而把本来读对的「空调」改成「空跳」（tiào 四声，错），越修越糟。
 * 加词前必须先用 pypinyin 验一遍，别凭语感。
 *
 * 替换原则：换成**同声调**的常见字，保证 pypinyin 与声学模型都读对。
 */
const POLYPHONE_TABLE = [
  // pypinyin 对「都会」整体误判成 du1（把「都」当 dū，如「都市」）
  ['都会', '兜会', 'dōu huì'],
  // 「睡不着」被当成轻声 zhe；「睡着」单独作词时它又读对了，所以只修这个长词
  ['睡不着', '睡不招', 'shuì bù zháo'],
];

/** 按词表把实测读错的词换成同音的确定写法。长词优先，避免被短词先截断。 */
function fixPolyphones(text) {
  if (!text || !/[\u4e00-\u9fa5]/.test(text)) return text;
  const sorted = POLYPHONE_TABLE.slice().sort((a, b) => b[0].length - a[0].length);
  let out = text;
  for (const [from, to] of sorted) {
    if (out.includes(from)) out = out.split(from).join(to);
  }
  return out;
}
/**
 * Delete cached clips, but only files this plugin could have written.
 *
 * The old version unlinked every `*.wav` in CACHE_DIR. CACHE_DIR honours
 * `FAIRY_SPEAK_CACHE`, so a user who pointed it at (or whose environment pointed it at)
 * a music folder would lose every `.wav` there on `/clear` and again on DSH exit. An
 * accepted cache entry is `<40 hex>.wav`, so that is the only shape removed now, and
 * anything else in the directory is left alone.
 */
const CACHE_FILE = /^[0-9a-f]{40}\.wav$/;

function collectCacheFiles(names) {
  return names.filter((name) => CACHE_FILE.test(name));
}

/** Ask the TTS service to synthesise, then persist the bytes under the cache key. */
async function synthesise(service, payload, key) {
  const ref = resolveRefAudio(payload);
  if (ref.error) throw new Error(ref.error);
  // GPT-SoVITS v3 rejects an empty transcript outright; resolve it before building the
  // body so the failure reads as a comprehensible message instead of a 400 from upstream.
  const promptText = await resolveRefText(payload, ref.value);
  if (!promptText) {
    throw new Error(
      `参考音频缺少台词：${ref.value} 旁边没有可用的 .json（transcription 为空）。`
      + `请换一个语音包音色，或设置环境变量 ${REF_TEXT_ENV}`,
    );
  }
  const body = {
    // 送进合成前统一修多音字；缓存键已按原文算好，替换不影响去重。
    text: fixPolyphones(payload.text),
    text_lang: payload.lang || 'zh',
    // The reference clip anchors the timbre; it is user-supplied (see resolveRefAudio).
    ref_audio_path: ref.value,
    prompt_text: promptText,
    prompt_lang: payload.promptLang || payload.lang || 'zh',
    top_k: 15,
    top_p: 1,
    temperature: 1,
    // 参数实测（2026-11-25，预热之后、同一参考音，各测 3 轮取稳）：
    //   短句 13/29/39 字：cut3 2.99 / 4.09 / 6.29s（cut0 与它几乎无差别）
    //   长句 195 字：batch1 = 41.4s    batch4 = 24.2s
    //                batch8 = 18.4s    batch16 = 18.5s（不再提升）
    // 结论：长句慢的真凶是 batch_size=1 没并行，跟切分方式无关；
    // cut3 在长文本上更稳所以保留，batch 取 8。
    text_split_method: payload.split || 'cut3',
    batch_size: Number(payload.batch) > 0 ? Number(payload.batch) : 8,
    speed_factor: Number(payload.speed ?? 1) || 1,
    media_type: 'wav',
    streaming_mode: false,
    // 32 是上游默认；实测 16 步的频谱与时长都和 32 无差别、耗时省一半（见 SAMPLE_STEPS）。
    sample_steps: Number(payload.sampleSteps) > 0 ? Number(payload.sampleSteps) : SAMPLE_STEPS,
  };
  const response = await fetch(`${service}/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`朗读服务返回 ${response.status}${detail ? `：${detail.slice(0, 160)}` : ''}`);
  }
  const audio = Buffer.from(await response.arrayBuffer());
  if (!audio.length) throw new Error('朗读服务返回空音频');
  await mkdir(CACHE_DIR, { recursive: true });
  const file = join(CACHE_DIR, `${key}.wav`);
  await writeFile(file, audio);
  return { file, bytes: audio.length };
}

async function sendCached(req, res, key) {
  const file = join(CACHE_DIR, `${key}.wav`);
  let info;
  try {
    info = await stat(file);
  } catch {
    return sendJson(res, 404, { ok: false, error: '缓存不存在' });
  }
  const total = info.size;
  const range = req.headers.range;
  res.setHeader('Content-Type', 'audio/wav');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'no-store');
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
    if (match) {
      // A suffix range (`bytes=-500`) means the LAST 500 bytes; the old code read it as
      // `start=0, end=500`, so seeking to the end of a clip replayed the beginning.
      let start;
      let end;
      if (!match[1] && match[2]) {
        const suffix = Number(match[2]);
        if (!Number.isFinite(suffix) || suffix <= 0) {
          res.statusCode = 416;
          res.setHeader('Content-Range', `bytes */${total}`);
          return res.end();
        }
        start = Math.max(0, total - suffix);
        end = total - 1;
      } else if (!match[1] && !match[2]) {
        // `bytes=-` names no range; fall through to the whole file.
        start = undefined;
      } else {
        start = Number(match[1]);
        end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      }
      if (start !== undefined) {
        if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
          res.statusCode = 416;
          res.setHeader('Content-Range', `bytes */${total}`);
          return res.end();
        }
        res.statusCode = 206;
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', String(end - start + 1));
        return guardStream(createReadStream(file, { start, end }), res).pipe(res);
      }
    }
  }
  res.statusCode = 200;
  res.setHeader('Content-Length', String(total));
  return guardStream(createReadStream(file), res).pipe(res);
}

export function apply(ctx, config = {}) {
  // The reference clip is user-owned data: the settings box wins per request, so Config
  // is only the fallback for an unset field. Reading it here (not at module load) also
  // means a Config edit is picked up on the next apply.
  //
  // Config fields are `.volatile()`, so Schemastery hands back a reference object
  // rather than the string itself. Unwrap it: the `typeof === 'string'` test below is
  // false for an object, which silently drops the timbre clip.
  const plainRefAudio = deref(config?.refAudio);
  configRefAudio = typeof plainRefAudio === 'string' ? plainRefAudio : '';
  ctx.inject(['webServer'], (scoped) => {
    const server = scoped.webServer;
    /**
     * The settings UI is the source of truth for the service address, so callers may
     * pass it per request (?service= / body.service). The plugin Config is only the
     * fallback for an unset field — reading Config alone made the settings box inert.
     */
    const plainService = deref(config?.service);
    const resolveService = (override) => normalizeService(override ?? plainService);

    scoped.effect(
      () => server.register({
        kind: 'prefix',
        path: ROUTE,
        handler: async (req, res) => {
          if (!allowLoopback(req, res, optionalConnection(scoped))) return;
          const url = new URL(String(req.url ?? '/'), 'http://127.0.0.1');
          const tail = url.pathname.slice(ROUTE.length) || '/';
          try {
            if (tail === '/health') {
              const svc = resolveService(url.searchParams.get('service'));
              if (svc.error) return sendJson(res, 200, { ok: false, service: '', reachable: false, error: svc.error });
              let reachable = false;
              let detail = '';
              try {
                // Probe a GET endpoint that answers 200 on a healthy api_v2 service.
                // (`/tts` is POST-only, so pinging it would log a 500 and look like a failure.)
                const ping = await fetch(`${svc.base}/docs`, {
                  method: 'GET',
                  signal: AbortSignal.timeout(2500),
                });
                // Any HTTP answer means the service is listening; 200 means fully ready.
                reachable = ping.status < 500;
                detail = reachable ? '服务在线' : `HTTP ${ping.status}`;
              } catch (error) {
                detail = String(error?.message ?? error).slice(0, 120);
              }
              return sendJson(res, 200, { ok: true, service: svc.base, reachable, detail, cacheDir: CACHE_DIR });
            }

            if (tail === '/tts' && String(req.method).toUpperCase() === 'POST') {
              const payload = await readBody(req);
              const svc = resolveService(payload?.service);
              if (svc.error) return sendJson(res, 400, { ok: false, error: svc.error });
              const text = String(payload?.text ?? '').trim();
              if (!text) return sendJson(res, 400, { ok: false, error: '缺少 text' });
              if (text.length > MAX_TEXT) return sendJson(res, 400, { ok: false, error: `文本过长（上限 ${MAX_TEXT} 字）` });
              const key = cacheKeyFor({ text, lang: payload.lang, voice: payload.voice, speed: payload.speed });
              const cached = join(CACHE_DIR, `${key}.wav`);
              try {
                const info = await stat(cached);
                if (info.size > 0) return sendJson(res, 200, { ok: true, key, cached: true, bytes: info.size });
              } catch {
                /* not cached yet */
              }
              const { bytes } = await synthesise(svc.base, { ...payload, text }, key);
              return sendJson(res, 200, { ok: true, key, cached: false, bytes });
            }

            if (tail === '/audio') {
              const key = String(url.searchParams.get('key') ?? '').trim();
              if (!/^[0-9a-f]{40}$/.test(key)) return sendJson(res, 400, { ok: false, error: 'key 不合法' });
              return await sendCached(req, res, key);
            }

            if (tail === '/clear') {
              // Cache is content-addressed and harmless to drop; let the UI reclaim space.
              // Only filenames this plugin writes are removed — see collectCacheFiles.
              await mkdir(CACHE_DIR, { recursive: true });
              const { readdir, unlink } = await import('node:fs/promises');
              const names = collectCacheFiles(await readdir(CACHE_DIR));
              let removed = 0;
              for (const name of names) {
                try {
                  await unlink(join(CACHE_DIR, name));
                  removed += 1;
                } catch {
                  /* ignore */
                }
              }
              return sendJson(res, 200, { ok: true, removed });
            }

            if (tail === '/stream') {
              /**
               * 流式朗读：把上游的分块音频直接转发给浏览器，不等整段合成完。
               *
               * 实测（195 字，2026-11-25）：
               *   非流式        ：10.6s 才拿到整段
               *   streaming=2/3 ：3.7s 拿到第一块，10.8s 结束
               * 所以首句出声时间能砍掉约 2/3。
               *
               * 上游返回的是**单一 RIFF 头 + 连续 PCM**（不是多个 wav 拼接），
               * 所以浏览器拿到就能按普通 wav 边下载边解码播放。
               * 注意：这条路径不写缓存——边播边存意义不大，而且流式内容不完整时
               * 落盘会污染缓存。
               */
              /** 参数走 query（<audio> 只能发 GET，发不了 JSON body）。 */
              const payload = {
                text: url.searchParams.get('text') || '',
                lang: url.searchParams.get('lang') || 'zh',
                speed: Number(url.searchParams.get('speed') || 1) || 1,
                service: url.searchParams.get('service') || undefined,
              };
              if (!payload.text) return sendJson(res, 400, { ok: false, error: '缺少 text' });
              // `/tts` enforces MAX_TEXT on its JSON body; this GET path had no bound at
              // all, so a caller could push an unbounded string into the TTS model (and
              // into the URL) straight from a query string.
              if (payload.text.length > MAX_TEXT) return sendJson(res, 400, { ok: false, error: `文本过长（上限 ${MAX_TEXT} 字）` });
              const svc = resolveService(payload.service);
              if (svc.error) return sendJson(res, 400, { ok: false, error: svc.error });
              /**
               * batch_size 的选择直接决定「会不会卡」。
               *
               * 实测（13.5 秒音频，2026-11-25，各档单跑）：
               *   batch=1：首块 3.9s，总共 17.0s → 1.26x 实时（合成比播放慢，必卡）
               *   batch=2：首块 4.1s，总共 12.3s → 0.90x（只快 10%，长句仍会耗尽缓冲）
               *   batch=4：首块 6.4s，总共 10.0s → 0.74x（有 26% 余量）
               *   batch=8：首块 6.6s，总共  6.9s → 0.49x（余量最大，首块最慢）
               *
               * 1.x 倍率意味着合成追不上播放，播放器缓冲见底就卡一下——这正是
               * 「流式过程中突然卡住」的原因。0.7x 以下才有稳定余量。
               *
               * 折中：短句用 batch=1 保首块速度（一次就出完，不存在卡顿问题）；
               * 长句用 batch=4，兼顾首块（6.4s）与流畅（0.74x）。不用 8 是因为
               * 首块 6.6s 太慢，而 4 的 0.74x 已经够用。
               */
              const isLong = String(payload.text || '').length > 60;
              const ref = resolveRefAudio(payload);
              if (ref.error) return sendJson(res, 400, { ok: false, error: ref.error });
              // Same requirement as synthesise(): v3 will not run without a transcript.
              // Checked here as well because this path is the one that used to answer
              // 200 with an empty body and leave the browser saying "no supported sources".
              const promptText = await resolveRefText(payload, ref.value);
              if (!promptText) {
                return sendJson(res, 400, {
                  ok: false,
                  error: `参考音频缺少台词：${ref.value} 旁边没有可用的 .json（transcription 为空）。`
                    + `请换一个语音包音色，或设置环境变量 ${REF_TEXT_ENV}`,
                });
              }
              const upstream = await fetch(`${svc.base}/tts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  text: fixPolyphones(payload.text),
                  text_lang: payload.lang || 'zh',
                  ref_audio_path: ref.value,
                  prompt_text: promptText,
                  prompt_lang: payload.promptLang || payload.lang || 'zh',
                  top_k: 15,
                  top_p: 1,
                  temperature: 1,
                  text_split_method: 'cut5',
                  batch_size: isLong ? 4 : 1,
                  speed_factor: Number(payload.speed ?? 1) || 1,
                  media_type: 'wav',
                  // 2 = 中等质量/较快；3 更快但音质降一档，2 与 3 首块延迟几乎相同。
                  streaming_mode: 2,
                  sample_steps: SAMPLE_STEPS,
                }),
              });
              if (!upstream.ok) {
                const detail = await upstream.text().catch(() => '');
                return sendJson(res, 502, { ok: false, error: `上游 ${upstream.status}${detail ? `：${detail.slice(0, 160)}` : ''}` });
              }
              /**
               * A 200 does NOT guarantee audio. GPT-SoVITS answers 200 with an
               * empty body when synthesis raises internally, and forwarding that
               * leaves the browser reporting "The element has no supported
               * sources." — a message that names no cause and no layer. Read the
               * first chunk here so an unusable response becomes a real error.
               */
              const reader = upstream.body?.getReader();
              let head = Buffer.alloc(0);
              let headDone = false;
              // 头部通常 44 字节；循环读到 data 块长度字段为止。
              while (reader && !headDone) {
                const { value, done } = await reader.read();
                if (done) break;
                head = Buffer.concat([head, Buffer.from(value)]);
                if (head.length >= 44) {
                  const dataPos = head.indexOf(Buffer.from('data'));
                  if (dataPos >= 0 && head.length >= dataPos + 8) headDone = true;
                  else if (head.length > 4096) headDone = true; // 异常头部：不再等
                }
              }
              // Empty (or not-a-WAV) response: report the real reason instead of piping
              // nothing to the player.
              if (!head.length || head.indexOf(Buffer.from('RIFF')) !== 0) {
                const detail = head.toString('utf8', 0, Math.min(200, head.length)).trim();
                return sendJson(res, 502, {
                  ok: false,
                  error: `朗读服务返回了空音频${detail ? `：${detail}` : '（检查参考音频台词与模型日志）'}`,
                });
              }
              res.statusCode = 200;
              res.setHeader('Content-Type', 'audio/wav');
              res.setHeader('Cache-Control', 'no-store');
              /**
               * 上游流式响应的 WAV 头里 RIFF/data 两个长度字段都是占位值
               * （实测 36 和 0，实际数据 86KB+），浏览器据此判定「没有音频」，
               * 表现是点了没声或播放断续。
               *
               * 修法：把这两个字段改写成 0xFFFFFFFF。这是流式 WAV 的惯例标记，
               * 表示「长度未知，一直播到流结束」，Chrome/Edge 都支持。
               * 必须**先读够头部再转发**，不能边读边盲转。
               */
              // 回填长度字段（小端）。
              if (head.length >= 8) head.writeUInt32LE(0xffffffff, 4);
              const dataAt = head.indexOf(Buffer.from('data'));
              if (dataAt >= 0 && head.length >= dataAt + 8) {
                head.writeUInt32LE(0xffffffff, dataAt + 4);
              }
              res.write(head);
              const { Readable } = await import('node:stream');
              // 把剩余部分包成 Node 流继续转发。
              const rest = new Readable({
                read() {
                  reader.read().then(({ value, done }) => {
                    if (done) this.push(null);
                    else this.push(Buffer.from(value));
                  }).catch(() => this.destroy());
                },
              });
              rest.on('error', () => {
                try { res.destroy(); } catch { /* ignore */ }
              });
              // 浏览器提前断开（用户暂停后关页面）时别让上游流悬着。
              res.on('close', () => {
                try {
                  if (!rest.destroyed) rest.destroy();
                  reader.cancel().catch(() => {});
                } catch { /* ignore */ }
              });
              rest.pipe(res);
              return;
            }

            return sendJson(res, 404, { ok: false, error: 'unknown-route' });
          } catch (error) {
            return sendJson(res, 500, { ok: false, error: String(error?.message ?? error).slice(0, 200) });
          }
        },
      }),
      'dsh-fairy-speak: route',
    );

    /**
     * DSH 退出时清掉音频缓存。
     *
     * 缓存是「文本哈希 → wav」的内容寻址盘，不清理会一直涨（实测 46 个文件
     * 就有 33.6MB，长期用下去很占空间）。这些文件删掉只会让下次多点几秒合成，
     * 没有任何功能依赖，所以退出时直接全清是最省心的策略。
     * 用同步 API：进程正在退出，异步 unlink 可能来不及跑完。
     */
    scoped.effect(() => () => {
      try {
        // Only files this plugin writes: CACHE_DIR is configurable through
        // FAIRY_SPEAK_CACHE, and clearing every *.wav there would delete user audio.
        const names = collectCacheFiles(readdirSync(CACHE_DIR));
        for (const name of names) {
          try {
            unlinkSync(join(CACHE_DIR, name));
          } catch {
            /* 单个文件删不掉不影响其它文件 */
          }
        }
      } catch {
        /* 目录不存在或没权限：退出阶段静默放弃 */
      }
    }, 'dsh-fairy-speak: cache cleanup on exit');
  });
}

export const SPEAK_ROUTE = ROUTE;
export const SPEAK_DEFAULT_SERVICE = DEFAULT_SERVICE;
