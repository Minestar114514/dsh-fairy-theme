/**
 * dsh-fairy-voice — host half of the Fairy voice pack.
 *
 * Serves the loopback route the browser half needs to turn a *directory path* into
 * playable audio, because a renderer cannot read the local filesystem directly.
 *
 *   GET /dsh-fairy-voice/manifest?dir=<abs path>
 *       → { ok, source: "manifest"|"indexed", files: string[]|null[], scan?: string[] }
 *         Prefers `voicepack.json` inside the directory ({ "files": ["1.mp3", ...] }
 *         or { "lines": { "1": "a.mp3" } }); otherwise falls back to index-named
 *         audio files (01.mp3 … 20.mp3) discovered by directory scan.
 *
 *   GET /dsh-fairy-voice/audio?dir=<abs path>&file=<name>
 *       → the audio bytes, with Range support so the renderer can seek.
 *
 * Security: loopback only, and the resolved file must stay inside the requested
 * directory. Path traversal is rejected rather than sanitised. Both checks are in
 * ./guard.js: a string-prefix test alone is not enough because it does not resolve
 * symlinks or junctions, so the directory and the candidate are compared with realpath.
 *
 * @module dsh-fairy-voice
 */
import { createReadStream } from 'node:fs';
import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import { extname, isAbsolute, join, resolve, sep } from 'node:path';
import { allowLocal, guardStream, optionalConnection } from './guard.js';

const ROUTE = '/dsh-fairy-voice';
const AUDIO_EXT = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.flac', '.aac', '.opus', '.webm']);
const LINE_COUNT = 20;
const MIME = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.flac': 'audio/flac',
  '.aac': 'audio/aac',
  '.opus': 'audio/ogg',
  '.webm': 'audio/webm',
};

const sendJson = (res, status, body) => {
  if (res.writableEnded || res.destroyed) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
};

const allowLoopback = (req, res, connection) => allowLocal(req, res, sendJson, connection);

/** Read `?dir=` and make sure it is an absolute, existing directory. */
async function resolveDir(url) {
  const dir = String(url?.searchParams?.get('dir') ?? '').trim();
  if (!dir) return { error: '缺少 dir 参数' };
  if (!isAbsolute(dir)) return { error: '需要绝对路径' };
  const absolute = resolve(dir);
  try {
    const info = await stat(absolute);
    if (!info.isDirectory()) return { error: '不是一个目录' };
  } catch {
    return { error: '目录不存在或无法访问' };
  }
  // Real path, so a junction or symlink in the configured directory is expanded once
  // here instead of letting a later comparison be fooled by an unexpanded link.
  let real;
  try {
    real = await realpath(absolute);
  } catch {
    return { error: '目录不存在或无法访问' };
  }
  return { dir: absolute, real };
}

/** `<dir>/voicepack.json` → an ordered list of at most LINE_COUNT filenames. */
async function readManifest(dir) {
  let raw;
  try {
    raw = await readFile(join(dir, 'voicepack.json'), 'utf8');
  } catch {
    return null;
  }
  // Windows editors (Notepad, PowerShell's Out-File) commonly prepend a UTF-8 BOM,
  // which JSON.parse rejects. Strip it before parsing.
  if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const files = new Array(LINE_COUNT).fill(null);
  const assign = (index, name) => {
    const slot = Number(index) - 1;
    if (!Number.isInteger(slot) || slot < 0 || slot >= LINE_COUNT) return;
    const value = String(name ?? '').trim();
    if (value) files[slot] = value;
  };
  // { "files": ["a.mp3", ...] }
  if (Array.isArray(parsed?.files)) {
    parsed.files.forEach((name, index) => assign(index + 1, name));
    return files.some(Boolean) ? files : null;
  }
  // { "lines": { "1": "a.mp3", "3": "c.wav" } }  (also accepts an array form)
  const lines = parsed?.lines;
  if (Array.isArray(lines)) {
    lines.forEach((entry, index) => {
      if (typeof entry === 'string') assign(index + 1, entry);
      else if (entry && typeof entry === 'object') assign(entry.index ?? index + 1, entry.file ?? entry.path ?? entry.name);
    });
    return files.some(Boolean) ? files : null;
  }
  if (lines && typeof lines === 'object') {
    for (const [key, entry] of Object.entries(lines)) {
      if (typeof entry === 'string') assign(key, entry);
      else if (entry && typeof entry === 'object') assign(entry.index ?? key, entry.file ?? entry.path ?? entry.name);
    }
    return files.some(Boolean) ? files : null;
  }
  return null;
}

/** Index-named fallback: `01.mp3`, `3.wav`, `line12.m4a` → ordered. */
async function scanIndexed(dir) {
  let names;
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const found = [];
  for (const name of names) {
    if (!AUDIO_EXT.has(extname(name).toLowerCase())) continue;
    const match = /(?:^|\D)(\d{1,2})(?!\d)/.exec(name);
    if (!match) continue;
    const index = Number(match[1]);
    if (!Number.isInteger(index) || index < 1 || index > LINE_COUNT) continue;
    found.push({ index, name });
  }
  found.sort((a, b) => a.index - b.index || a.name.localeCompare(b.name));
  const files = new Array(LINE_COUNT).fill(null);
  for (const item of found) {
    if (!files[item.index - 1]) files[item.index - 1] = item.name;
  }
  return files;
}

/** Every audio file in the directory, so the UI can explain a bad naming scheme. */
async function scanAudio(dir) {
  try {
    const names = await readdir(dir);
    return names.filter((name) => AUDIO_EXT.has(extname(name).toLowerCase())).sort().slice(0, 200);
  } catch {
    return [];
  }
}

/**
 * Resolve `?file=` and refuse anything escaping the directory.
 *
 * The string test alone is not a security boundary: a symlink or NTFS junction *inside*
 * the configured directory resolves to a target outside it, and `resolve()` does not
 * follow links. So the candidate's real path is compared against the directory's real
 * path, and a name that realpath cannot resolve is treated as escaping.
 */
async function resolveAudioFile(dir, realDir, file) {
  const name = String(file ?? '').trim();
  if (!name) return { error: '缺少 file 参数' };
  // Windows streams and device names (`a.wav:stream`, `CON`) are not audio files.
  if (name.includes(':')) return { error: '文件名不合法' };
  const absolute = resolve(join(dir, name));
  if (absolute !== dir && !absolute.startsWith(dir + sep)) return { error: '文件不在目录内' };
  if (!AUDIO_EXT.has(extname(absolute).toLowerCase())) return { error: '不是支持的音频格式' };
  let real;
  try {
    real = await realpath(absolute);
  } catch {
    return { error: 'not-found' };
  }
  if (real !== realDir && !real.startsWith(realDir + sep)) return { error: '文件不在目录内' };
  return { file: real };
}

/** Stream the file, honouring a single Range request. */
async function sendAudio(req, res, absolute) {
  let info;
  try {
    info = await stat(absolute);
    if (!info.isFile()) return sendJson(res, 404, { ok: false, error: 'not-a-file' });
  } catch {
    return sendJson(res, 404, { ok: false, error: 'not-found' });
  }
  const type = MIME[extname(absolute).toLowerCase()] ?? 'application/octet-stream';
  const total = info.size;
  const range = parseRange(String(req.headers?.range ?? '').trim(), total);
  res.setHeader('Content-Type', type);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'no-store');
  if (range === 'unsatisfiable') {
    res.statusCode = 416;
    res.setHeader('Content-Range', `bytes */${total}`);
    return res.end();
  }
  if (range) {
    res.statusCode = 206;
    res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${total}`);
    res.setHeader('Content-Length', String(range.end - range.start + 1));
    guardStream(createReadStream(absolute, { start: range.start, end: range.end }), res).pipe(res);
    return;
  }
  res.statusCode = 200;
  res.setHeader('Content-Length', String(total));
  guardStream(createReadStream(absolute), res).pipe(res);
}

/**
 * Parse a single-range `Range` header against a known length.
 *
 * The previous regex collapsed `bytes=-500` (the *last* 500 bytes, RFC 7233 §2.1) into
 * `start=0, end=500`, so a player seeking to the end got the beginning of the file.
 * A suffix range has no start and a negative implied offset.
 *
 * @param header - the raw header value.
 * @param total - the entity length.
 * @returns undefined for "serve the whole file", the resolved bounds, or 'unsatisfiable'.
 */
function parseRange(header, total) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match) return undefined;
  const [, rawStart, rawEnd] = match;
  // `bytes=-` names no range at all: ignore the header rather than guess.
  if (!rawStart && !rawEnd) return undefined;
  if (!rawStart) {
    const suffix = Number(rawEnd);
    if (!Number.isFinite(suffix) || suffix <= 0) return 'unsatisfiable';
    const start = Math.max(0, total - suffix);
    return { start, end: total - 1 };
  }
  const start = Number(rawStart);
  const end = rawEnd ? Math.min(Number(rawEnd), total - 1) : total - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) return 'unsatisfiable';
  return { start, end };
}

export function apply(ctx) {
  ctx.inject(['webServer'], (scoped) => {
    const server = scoped.webServer;
    scoped.effect(
      () => server.register({
        kind: 'prefix',
        path: ROUTE,
        handler: async (req, res) => {
          if (!allowLoopback(req, res, optionalConnection(scoped))) return;
          const url = new URL(String(req.url ?? '/'), 'http://127.0.0.1');
          const tail = url.pathname.slice(ROUTE.length) || '/';
          try {
            if (tail === '/manifest' || tail === '/') {
              const target = await resolveDir(url);
              if (target.error) return sendJson(res, 400, { ok: false, error: target.error });
              const forRead = target.dir;
              const manifest = await readManifest(forRead);
              if (manifest) {
                return sendJson(res, 200, { ok: true, source: 'manifest', dir: forRead, files: manifest, scan: await scanAudio(forRead) });
              }
              const files = await scanIndexed(forRead);
              if (!files.some(Boolean)) {
                return sendJson(res, 200, { ok: true, source: 'indexed', dir: forRead, files: new Array(LINE_COUNT).fill(null), scan: await scanAudio(forRead) });
              }
              return sendJson(res, 200, { ok: true, source: 'indexed', dir: forRead, files, scan: await scanAudio(forRead) });
            }
            if (tail === '/audio') {
              const target = await resolveDir(url);
              if (target.error) return sendJson(res, 400, { ok: false, error: target.error });
              const picked = await resolveAudioFile(target.dir, target.real, url.searchParams.get('file'));
              if (picked.error) return sendJson(res, 400, { ok: false, error: picked.error });
              return await sendAudio(req, res, picked.file);
            }
            return sendJson(res, 404, { ok: false, error: 'unknown-route' });
          } catch (error) {
            return sendJson(res, 500, { ok: false, error: String(error?.message ?? error).slice(0, 200) });
          }
        },
      }),
      'dsh-fairy-voice: route',
    );
  });
}
