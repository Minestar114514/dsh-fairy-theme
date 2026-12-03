// Verify the packed tarball: identity, completeness, and that no feature was dropped.
//
// This reads the artifact that will actually be uploaded, not the working tree. The
// 1.2.5 tarball was 148 KB and 17 files — it silently omitted host/speak.js,
// host/tts-service.js, host/voice-pack.js and shipped a 574 KB client.js without the
// speak/dock/TTS code, while every in-tree test passed. Those checks ran against the
// source, not the tarball, so nothing noticed.
//
// Usage:  node build/verify-release.mjs [path/to/file.tgz]
// Default: the newest *.tgz in release/.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const suite = join(here, '..');
const release = join(suite, 'release');
const source = join(suite, 'packages', 'dsh-fairy');

/** @returns the newest tarball in release/. */
function newestTarball() {
  const names = readdirSync(release).filter((name) => name.endsWith('.tgz'));
  if (names.length === 0) throw new Error('no tarball in release/; run `npm run pack:plugin` first');
  names.sort((left, right) => statSync(join(release, right)).mtimeMs - statSync(join(release, left)).mtimeMs);
  return join(release, names[0]);
}

const tarball = process.argv[2] ? join(process.cwd(), process.argv[2]) : newestTarball();

/** Minimal ustar reader: npm tarballs are plain gzip + tar with no long-name extension. */
function readTarEntries(buffer) {
  const entries = new Map();
  let offset = 0;
  const readString = (start, length) => {
    const slice = buffer.subarray(start, start + length);
    const end = slice.indexOf(0);
    return slice.subarray(0, end === -1 ? slice.length : end).toString('utf8');
  };
  while (offset + 512 <= buffer.length) {
    const name = readString(offset, 100);
    if (!name) break;
    const prefix = readString(offset + 345, 155);
    const full = prefix ? `${prefix}/${name}` : name;
    const size = Number.parseInt(readString(offset + 124, 12).trim() || '0', 8) || 0;
    const type = String.fromCharCode(buffer[offset + 156]) || '0';
    if (type === '0' || type === '\0' || type === '') {
      entries.set(full, buffer.subarray(offset + 512, offset + 512 + size));
    }
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  return entries;
}

const bytes = readFileSync(tarball);
const sha256 = createHash('sha256').update(bytes).digest('hex');
const entries = readTarEntries(gunzipSync(bytes));

/** Look one package-relative file up in the tarball. */
const read = (relative) => {
  const key = `package/${relative}`;
  const value = entries.get(key);
  assert.ok(value, `tarball is missing ${relative}`);
  return value.toString('utf8');
};

// ── identity: the published name and loader row must be the publish name ───────
const manifest = JSON.parse(read('package.json'));
const sidecarPath = `${tarball}.sha256`;
const sidecar = readFileSync(sidecarPath, 'utf8').trim();
assert.equal(sidecar.split(/\s+/)[0], sha256, 'sidecar hash must match the tarball bytes');
assert.match(sidecar, /\.tgz$/, 'sidecar must name the tarball');

assert.equal(manifest.private, false, 'published package must not be private');
assert.notEqual(manifest.name, 'dsh-fairy', 'the public name must differ from the taken repository name');
assert.ok(manifest.engines?.dsh, 'manifest must declare the DSH compatibility range');
assert.equal(manifest.dsh?.bundle?.patch, './cordis.patch.yml');
assert.equal(manifest.dsh?.client?.platform, 'web');

// ── completeness: every runtime file present, none of them truncated ──────────
const required = [
  'lib/index.js', 'lib/client.js', 'lib/diagnostics.js',
  'host/balance.js', 'host/model-balance.js', 'host/voice-pack.js',
  'host/speak.js', 'host/tts-service.js', 'host/guard.js',
  'cordis.patch.yml', 'locale/en.json', 'locale/zh.json', 'icon.svg',
  'README.md', 'CHANGELOG.md', 'LICENSE', 'NOTICE', 'FONT-LICENSES.md',
  'licenses/Apache-2.0.txt', 'licenses/Fairy-DSH-NOTICE.txt', 'licenses/ZZZ-theme-MIT.txt',
];
const missing = required.filter((relative) => !entries.has(`package/${relative}`));
assert.deepEqual(missing, [], `tarball is missing: ${missing.join(', ')}`);

// The shipped client must be at least as large as the source artifact: a much smaller
// one means the merge ran and deleted the merged-only modules. Compare UTF-8 bytes, not
// string length — the bundle carries Chinese comments, so char count understates size.
const sourceClientBytes = statSync(join(source, 'lib', 'client.js')).size;
const shippedClient = read('lib/client.js');
const shippedClientBytes = Buffer.byteLength(shippedClient, 'utf8');
assert.ok(
  shippedClientBytes >= sourceClientBytes - 4096,
  `shipped client.js is ${shippedClientBytes} B but the source is ${sourceClientBytes} B — a lossy rebuild ran`,
);

// ── no dropped features: the merged-only modules must all be present ──────────
const FEATURES = [
  ['朗读模块', '//#region src/client/speak.js'],
  ['语音包模块', '//#region src/client/voice-pack.js'],
  ['朗读宿主路由', '/dsh-fairy-speak'],
  ['语音服务宿主路由', '/dsh-fairy-tts'],
  ['语音包宿主路由', '/dsh-fairy-voice'],
  ['侧边栏 dock', 'dsh-fairy-dock'],
  ['自动朗读设置', 'speakAutoRead'],
  ['TTS 服务行', 'TtsServiceRow'],
  ['朗读设置分区', '朗读服务状态'],
  ['ZZZ 样式表', '--dsh-zzz-plate'],
  ['Fairy 眼睛字标', 'HOLLOW DEEP DIVE'],
];
const lostFeatures = FEATURES.filter(([, marker]) => !shippedClient.includes(marker)).map(([label]) => label);
assert.deepEqual(lostFeatures, [], `tarball client.js lost features: ${lostFeatures.join(', ')}`);

// The host routes named above must be backed by real files, not just strings.
for (const [file, route] of [
  ['host/speak.js', '/dsh-fairy-speak'],
  ['host/tts-service.js', '/dsh-fairy-tts'],
  ['host/voice-pack.js', '/dsh-fairy-voice'],
]) {
  assert.ok(read(file).includes(route), `${file} does not serve ${route}`);
}

// ── no leaked absolute paths or credentials ───────────────────────────────────
// A comment or a Markdown code span may legitimately *name* a path that used to ship —
// documenting the fix is the point. What must never appear is an executable path, so
// strip comments, fenced blocks, and inline code spans before matching.
//
// The source spells these as JS string literals (`F:\\FairyVoice`), so a separator may
// appear once or twice. Matching only a single `[\\/]` is what let `F:\\FairyVoice`
// ship through a green `leakedPaths: 0`, so both spellings must match.
//
// Extra markers (a particular machine's directory or account name) come from
// FAIRY_PRIVATE_MARKERS as a comma-separated list, so this repository does not have to
// hard-code anyone's personal names.
const LOCAL_MARKERS = (process.env.FAIRY_PRIVATE_MARKERS || '')
  .split(',')
  .map((marker) => marker.trim())
  .filter(Boolean)
  .map((marker) => marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const PRIVATE_PATH = new RegExp(
  String.raw`[A-Za-z]:[\\/]{1,2}(?:FairyVoice|runningfile|deepseek\b)|C:[\\/]{1,2}Users[\\/]{1,2}(?!<)`
  + (LOCAL_MARKERS.length ? `|${LOCAL_MARKERS.join('|')}` : ''),
);
const leaky = [];
for (const [name, body] of entries) {
  if (!/\.(?:js|json|yml|md)$/.test(name)) continue;
  const text = body.toString('utf8');
  const stripped = text
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`\n]*`/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/^\s*#.*$/gm, '');
  if (PRIVATE_PATH.test(stripped)) leaky.push(name);
  if (/sk-[A-Za-z0-9]{16,}/.test(stripped)) leaky.push(`${name} (credential-shaped)`);
}
assert.deepEqual(leaky, [], `tarball leaks developer paths: ${leaky.join(', ')}`);

const patch = read('cordis.patch.yml');
for (const setting of ['voicePackEnabled: false', 'voiceAiEnabled: false', 'speakEnabled: false']) {
  assert.ok(patch.includes(setting), `optional integration must default off in the tarball: ${setting}`);
}
assert.ok(!/^\s+(?:speakRefAudio|ttsPython|ttsScript|ttsLogDir|voicePackPath|voiceAiPath):\s*['"]?[A-Za-z]:/m.test(patch),
  'tarball must not ship an absolute path default');

console.log(JSON.stringify({
  ok: true,
  tarball: tarball.split(/[\\/]/).pop(),
  name: manifest.name,
  version: manifest.version,
  bytes: bytes.length,
  sha256,
  files: [...entries.keys()].filter((name) => !name.endsWith('/')).length,
  clientBytes: shippedClientBytes,
  features: FEATURES.length,
  leakedPaths: 0,
}, null, 2));
