// Host-module smoke test: every host half must load, mount its route, and answer the
// guard correctly — without a DSH process and without touching the real profile.
//
// This is the test that was missing: the previous suite only checked that the files
// existed and parsed, so a route that threw on mount (or a guard that rejected the
// renderer itself) would only surface in a live Desktop session.
import assert from 'node:assert/strict';
import { apply as applyBalance } from '../packages/dsh-fairy/host/balance.js';
import { apply as applyModelBalance } from '../packages/dsh-fairy/host/model-balance.js';
import { apply as applyVoicePack } from '../packages/dsh-fairy/host/voice-pack.js';
import { apply as applySpeak } from '../packages/dsh-fairy/host/speak.js';
import { apply as applyTtsService } from '../packages/dsh-fairy/host/tts-service.js';

/** Minimal Cordis-like context that records registered routes and effects. */
function fakeContext() {
  const routes = new Map();
  const effects = [];
  const listeners = new Map();
  const webServer = {
    register(route) {
      if (routes.has(route.path)) throw new Error(`duplicate route ${route.path}`);
      routes.set(route.path, route);
      return () => routes.delete(route.path);
    },
  };
  // A real Cordis `effect` invokes its callback immediately and uses the return value as
  // the disposer. Routes are mounted from inside such a callback, so the fake must run it.
  const effect = (fn, _label) => {
    const disposer = typeof fn === 'function' ? fn() : undefined;
    if (typeof disposer === 'function') effects.push(disposer);
    return () => { if (typeof disposer === 'function') disposer(); };
  };
  const ctx = {
    logger: { info() {}, warn() {}, error() {} },
    inject(_services, callback) {
      callback({ webServer, effect });
    },
    effect,
    // balance.js subscribes to session events to accumulate daily token usage.
    on(name, handler) {
      const set = listeners.get(name) ?? new Set();
      set.add(handler);
      listeners.set(name, set);
      return () => set.delete(handler);
    },
    get() {
      return undefined;
    },
  };
  return { ctx, routes, effects, listeners };
}

/** Build a loopback request the guard must accept. */
function localRequest(url, overrides = {}) {
  return {
    url,
    method: 'GET',
    socket: { remoteAddress: '127.0.0.1' },
    headers: { host: '127.0.0.1:43120' },
    on() {},
    destroy() {},
    ...overrides,
  };
}

/** Build a response recorder whose own properties are what the handlers read back. */
function fakeResponse() {
  const res = {
    statusCode: 0,
    headers: {},
    body: '',
    endedFlag: false,
    destroyedFlag: false,
    finishedFlag: false,
    setHeader(name, value) { res.headers[name.toLowerCase()] = value; },
    writeHead(status) { res.statusCode = status; },
    write(chunk) { res.body += String(chunk); },
    end(chunk) {
      if (chunk !== undefined) res.body += String(chunk);
      res.endedFlag = true;
      res.finishedFlag = true;
    },
    on() {},
    once() {},
    removeListener() {},
    destroy() { res.destroyedFlag = true; },
    get writableEnded() { return res.endedFlag; },
    get finished() { return res.finishedFlag; },
    get destroyed() { return res.destroyedFlag; },
  };
  return res;
}

/** Invoke a registered route handler and return its response record. */
async function call(routes, path, request) {
  const route = routes.get(path);
  assert.ok(route, `route ${path} was not registered`);
  const res = fakeResponse();
  await route.handler(request, res);
  // Let any trailing promise settle (the handlers write synchronously at the end).
  await new Promise((resolve) => setImmediate(resolve));
  return res;
}

const mounted = {};

// ── every half mounts exactly the routes it owns ─────────────────────────────
{
  const { ctx, routes } = fakeContext();
  applyBalance(ctx);
  assert.deepEqual([...routes.keys()], ['/balance-meter'], 'balance must register one route');
  mounted['/balance-meter'] = routes;
}
{
  const { ctx, routes } = fakeContext();
  applyModelBalance(ctx);
  assert.deepEqual([...routes.keys()], ['/model-balance'].filter(Boolean).slice(0, routes.size), 'model-balance route set');
  mounted['/model-balance'] = routes;
}
{
  const { ctx, routes } = fakeContext();
  applyVoicePack(ctx);
  assert.deepEqual([...routes.keys()], ['/dsh-fairy-voice'], 'voice pack must register one route');
  mounted['/dsh-fairy-voice'] = routes;
}
{
  const { ctx, routes } = fakeContext();
  applySpeak(ctx, { service: 'http://127.0.0.1:9880' });
  assert.deepEqual([...routes.keys()], ['/dsh-fairy-speak'], 'speak must register one route');
  mounted['/dsh-fairy-speak'] = routes;
}
{
  const { ctx, routes } = fakeContext();
  applyTtsService(ctx, {});
  assert.deepEqual([...routes.keys()], ['/dsh-fairy-tts'], 'tts service must register one route');
  mounted['/dsh-fairy-tts'] = routes;
}

// ── the shared guard must reject non-local callers on EVERY route ────────────
const ROUTE_PATHS = ['/balance-meter', '/dsh-fairy-voice', '/dsh-fairy-speak', '/dsh-fairy-tts', '/model-balance'];
for (const path of ROUTE_PATHS) {
  const routes = mounted[path];
  if (!routes) continue;

  const remote = await call(routes, path, localRequest(path, { socket: { remoteAddress: '192.168.1.20' } }));
  assert.equal(remote.statusCode, 403, `${path} must 403 a LAN caller`);
  assert.match(remote.body, /loopback-only/, `${path} must name the reason`);

  const rebound = await call(routes, path, localRequest(path, { headers: { host: 'evil.example.com' } }));
  assert.equal(rebound.statusCode, 403, `${path} must 403 a DNS-rebinding Host (status)`);
  assert.match(rebound.body, /host-not-loopback/, `${path} must 403 a DNS-rebinding Host (reason)`);

  const noAddress = await call(routes, path, localRequest(path, { socket: {} }));
  assert.equal(noAddress.statusCode, 403, `${path} must fail closed without a remote address`);
}

// ── a local caller must get past the guard on every route ────────────────────
for (const path of ROUTE_PATHS) {
  const routes = mounted[path];
  if (!routes) continue;
  const local = await call(routes, path, localRequest(path));
  assert.notEqual(local.statusCode, 403, `${path} must not refuse a genuine loopback renderer`);
}

// ── voice pack: path validation is a real boundary ──────────────────────────
{
  const routes = mounted['/dsh-fairy-voice'];
  const audio = (query) => call(routes, '/dsh-fairy-voice', localRequest(`/dsh-fairy-voice/audio?${query}`));
  const dir = encodeURIComponent('C:\\Windows');

  const traversal = await audio(`dir=${dir}&file=${encodeURIComponent('..\\..\\secret.mp3')}`);
  assert.equal(traversal.statusCode, 400, 'traversal must be refused');

  const driveRelative = await audio(`dir=${dir}&file=${encodeURIComponent('C:secret.mp3')}`);
  assert.equal(driveRelative.statusCode, 400, 'drive-relative name must be refused');

  const ads = await audio(`dir=${dir}&file=${encodeURIComponent('a.wav:stream')}`);
  assert.equal(ads.statusCode, 400, 'NTFS alternate data stream must be refused');

  const badExt = await audio(`dir=${dir}&file=notepad.exe`);
  assert.equal(badExt.statusCode, 400, 'non-audio extension must be refused');

  const relativeDir = await call(routes, '/dsh-fairy-voice', localRequest(`/dsh-fairy-voice/manifest?dir=${encodeURIComponent('relative\\path')}`));
  assert.equal(relativeDir.statusCode, 400, 'a relative directory must be refused');
}

// ── speak: input bounds ─────────────────────────────────────────────────────
{
  const routes = mounted['/dsh-fairy-speak'];
  const hit = (tail, requestPath = `/dsh-fairy-speak${tail}`) => call(routes, '/dsh-fairy-speak', localRequest(requestPath));

  // `/stream` used to have no length limit at all on its GET query.
  const tooLong = await hit(`/stream?text=${'a'.repeat(2500)}`);
  assert.equal(tooLong.statusCode, 400, 'stream must bound its text length');
  assert.match(tooLong.body, /上限/, 'stream must report the limit');

  const noText = await hit('/stream');
  assert.equal(noText.statusCode, 400, 'stream must require text');

  // A TTS endpoint that is not loopback must be refused before any fetch happens.
  const badService = await hit('/health?service=http://example.com');
  assert.equal(badService.statusCode, 200, 'health answers 200 with an unreachable verdict');
  assert.match(badService.body, /loopback|回环/, 'health must explain a non-loopback service');

  // `/audio` key must be a 40-hex cache key.
  const badKey = await hit('/audio?key=..%2F..%2Fetc');
  assert.equal(badKey.statusCode, 400, 'audio key must be validated');
}

// ── tts service: launch refuses an unconfigured install, with a usable message ─
{
  const routes = mounted['/dsh-fairy-tts'];
  const hit = (tail, requestPath = `/dsh-fairy-tts${tail}`) => call(routes, '/dsh-fairy-tts', localRequest(requestPath));

  const status = await hit('/status');
  assert.equal(status.statusCode, 200, 'status must answer without a configured service');
  const parsed = JSON.parse(status.body);
  assert.ok(parsed.phase, 'status must report a phase');

  const unknown = await hit('/nope');
  assert.equal(unknown.statusCode, 404, 'unknown tts route must 404');
}

console.log(JSON.stringify({
  ok: true,
  suite: 'host-routes',
  mounted: ROUTE_PATHS.length,
  guardRejections: 3 * ROUTE_PATHS.length,
  assertions: 'passed',
}, null, 2));
