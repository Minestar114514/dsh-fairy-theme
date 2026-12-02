// Merge smoke test: evaluate the single `dsh-fairy` client module with the Desktop
// loader protocol, run apply() against a fake 0.2.x client context, and assert that
// all three merged parts actually applied (visual slots, balance card, collector).
//
// Run:  node build/test-merged-client.mjs
//
// This is the check that a "one package" build is still three working halves; it
// catches the merge mistakes (lost part, scope collision, bad namespace rewrite)
// before the bundle is installed.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const suite = join(here, '..');
const file = join(suite, 'packages', 'dsh-fairy', 'lib', 'client.js');
const source = readFileSync(file, 'utf8');

const reports = [];
const sandbox = buildSandbox();
vm.createContext(sandbox);
vm.runInContext(source, sandbox, { filename: file });

const captured = sandbox.window.__ModuleLoader__.captured;
if (!captured) throw new Error('client module did not call __ModuleLoader__.load()');
if (captured.id !== 'dsh-fairy') throw new Error(`module id is ${captured.id}, expected dsh-fairy`);

const react = {
  createElement: () => null,
  Fragment: {},
  useState: (value) => [typeof value === 'function' ? value() : value, () => {}],
  useEffect: () => {},
  useLayoutEffect: () => {},
  useInsertionEffect: () => {},
  useMemo: (fn) => fn(),
  useCallback: (fn) => fn,
  useRef: () => ({ current: null }),
  useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
  createContext: () => ({ Provider: () => null, Consumer: () => null }),
  memo: (component) => component,
  forwardRef: (component) => component,
};
const jsx = (component, props) => ({ component, props });
const stubs = { react, 'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: {} }, 'react-dom': { createPortal: () => null } };
const exportsValue = captured.factory((name) => {
  if (stubs[name]) return stubs[name];
  throw new Error(`unexpected require(${name})`);
});

for (const field of ['apply', 'inject', 'name']) {
  if (exportsValue[field] === undefined) throw new Error(`client exports missing ${field}`);
}
const expectedInject = ['slots', 'sessions', 'connection', 'remote', 'remote.settings'];
for (const service of expectedInject) {
  if (!exportsValue.inject.includes(service)) throw new Error(`inject union is missing ${service}`);
}

// Regression: keep the authored glitch effect, but do not wait for the host
// settings round-trip before switching the local UI or emit duplicate root attrs.
if (!source.includes('transition.mode.capture') || !source.includes('capturedFrame')) throw new Error('original HDD glitch transition must be preserved');
if (source.includes('this.frameAnimation = frame.animate(shakeFrames')) throw new Error('whole-frame shake must stay removed');
if (source.includes('reportFairyModeTrace') || source.includes('__fairy_toggle')) throw new Error('temporary transition diagnostics leaked into release');
if (!source.includes('dsh-fairy-font-style') || !source.includes('"inpin hongmengti"')) throw new Error('global inpin font stack missing');
if (!source.includes('--dsw-font-family-monospace')) throw new Error('monospace code font fallback missing');
if (!source.includes('dsh-fairy-zzz-style') || !source.includes('--dsh-zzz-plate')) throw new Error('static ZZZ skin missing');
if (!source.includes('--dsh-zzz-watermark') || !source.includes('auto 40vh') || !source.includes('data:image/png;base64,')) throw new Error('static ZZZ background watermark missing');
if (!source.includes('Static ZZZ composer') || !source.includes('--dsh-zzz-green:#00cc0c') || !source.includes('data-dsh-fairy-composer-material') || !source.includes('visibility:hidden!important')) throw new Error('ZZZ composer material override missing');
if (!source.includes('bottom-right character')) throw new Error('shell-overlay restoration missing');
if (!source.includes('--dsw-specific-menu:#f7f5ee') || !source.includes('--dsh-sidebar-board-color:#e6e2d6')) throw new Error('light ZZZ palette missing');
if (!source.includes('font-weight:400!important') || !source.includes('font-weight:500!important') || !source.includes('font-synthesis:none')) throw new Error('font weight hierarchy missing');
if (!source.includes('const stateSources = [...new Set([frame, ...frame.querySelectorAll(stateSelector)])];')) throw new Error('scoped snapshot state sync missing');
if (source.includes('target.scrollTop = source.scrollTop') || source.includes('target.scrollLeft = source.scrollLeft')) throw new Error('forced scroll layout returned to snapshot capture');
if (!source.includes('const applyLocal = () => {') || !source.includes('resolve(persist())')) throw new Error('optimistic local settings path missing');
if (!source.includes('root.getAttribute(name) !== next')) throw new Error('idempotent document-mode synchronization missing');

const slotCalls = [];
const slotRenders = [];
const describeCalls = [];
const ctx = {
  remote: {
    settings: {
      async describe() {
        describeCalls.push(1);
        return {
          ok: true,
          value: {
            writable: true,
            hasDocument: true,
            namespaces: [{
              ns: 'fairy',
              revision: 7,
              value: {
                enabled: true, theme: 'dark', mascotVisible: false, powerMode: 'low-power',
                mascotScale: 1, mascotAnimationSpeed: 1, composerDockHeight: 132,
              },
            }],
          },
        };
      },
      async update(namespace, patch, revision) {
        return { ok: true, value: { ns: namespace, value: patch, revision: (revision ?? 0) + 1 } };
      },
    },
    $on() { return () => {}; },
  },
  on() { return () => {}; },
  effect(fn) { fn(); return () => {}; },
  slots: {
    inject(name, callback) { slotCalls.push(name); callback(); return () => {}; },
    register(options, factory) {
      slotRenders.push({ name: options.name, render: factory() });
      return () => {};
    },
  },
  sessions: {
    list: { subscribe() { return () => {}; }, getSnapshot() { return { ids: [], byId: {}, phase: 'ready', projectionsBySession: {} }; } },
    binding() { return undefined; },
  },
  connection: { rpc: async () => ({}) },
  get() { return undefined; },
  logger: { info() {}, warn() {}, error() {} },
};

let dispose;
try {
  dispose = exportsValue.apply(ctx);
} catch (error) {
  throw new Error(`merged apply() threw: ${error.message}`);
}
if (typeof dispose !== 'function') throw new Error('merged apply() must return a disposer');
await new Promise((resolve) => setTimeout(resolve, 80));

const failReports = reports.filter((report) => report.level === 'error');
if (failReports.length) throw new Error(`merged parts reported errors: ${JSON.stringify(failReports)}`);
if (describeCalls.length !== 1) throw new Error(`folded fairy settings must share one describe() subscription, got ${describeCalls.length}`);
for (const slot of ['shell.overlay', 'sidebar.footer.action', 'conversation.session.header.utilities', 'settings.section', 'conversation.hero.brand.mark']) {
  if (!slotCalls.includes(slot)) throw new Error(`merged apply did not reach the slot "${slot}" (a part is missing)`);
}

// The whole suite must claim exactly ONE settings.section. Voice-pack and read-aloud
// settings are groups inside it, not separate entries: a second registration would show
// up as a duplicate "HDD 视觉" row in the settings sidebar.
const settingsSections = slotRenders.filter((entry) => entry.name === 'settings.section');
if (settingsSections.length !== 1) {
  throw new Error(`expected exactly 1 settings.section registration, got ${settingsSections.length}`);
}

// The sidebar dock is the only surface that exposes 自动朗读, so its registration must
// survive a rebuild. Losing it silently is what a lossy merge looked like.
const dockSlot = slotRenders.filter((entry) => entry.name === 'sidebar.footer.action');
if (dockSlot.length < 2) {
  throw new Error(`sidebar.footer.action must carry both the balance card and the dock, got ${dockSlot.length}`);
}

// Merged-only modules: these exist in no legacy source half. Asserting on them here means a
// rebuild that drops them fails the smoke test instead of shipping a featureless theme.
for (const marker of [
  '//#region src/client/speak.js',
  '//#region src/client/voice-pack.js',
  '/dsh-fairy-speak',
  '/dsh-fairy-tts',
  'dsh-fairy-dock',
  'TtsServiceRow',
  // 「Fairy 朗读回复」 was merged into the 「Fairy 语音包」 group, so its old section
  // title is no longer a valid marker. Assert on the speak feature's own identifiers
  // instead — they survive UI regrouping, which is what this check is really about.
  '朗读服务状态',
  'SpeakStatus',
]) {
  if (!source.includes(marker)) throw new Error(`merged client lost a merged-only feature: ${marker}`);
}

// Hold the host write hostage: the local UI must still switch first. This is
// the actual responsiveness contract; a slow profile save must not freeze mode.
const stage = slotRenders.find((entry) => entry.name === 'shell.overlay');
const controller = stage?.render?.props?.controller;
if (!controller) throw new Error('could not capture the Fairy controller for optimistic toggle test');
let releaseUpdate;
let settled = false;
ctx.remote.settings.update = () => new Promise((resolve) => {
  releaseUpdate = () => resolve({
    ok: true,
    value: {
      ns: 'fairy', revision: 8,
      value: { enabled: false, theme: 'dark', mascotVisible: false, powerMode: 'low-power', mascotScale: 1, mascotAnimationSpeed: 1, composerDockHeight: 132 },
    },
  });
});
const setPromise = controller.set('enabled', false);
void setPromise.then(() => { settled = true; });
await new Promise((resolve) => setTimeout(resolve, 30));
if (controller.state.settings.enabled !== false) throw new Error('local UI waited for the host settings write');
if (sandbox.document.documentElement.hasAttribute('data-dsh-fairy-visual')) throw new Error('root Fairy attribute was not cleared optimistically');
if (settled) throw new Error('test setup failed: settings promise settled while host write is still pending');
if (typeof releaseUpdate !== 'function') throw new Error('settings persistence did not start after local switch');
releaseUpdate();
await setPromise;

dispose();
console.log(JSON.stringify({
  ok: true,
  id: captured.id,
  slots: [...new Set(slotCalls)],
  describeCalls: describeCalls.length,
  optimisticToggle: true,
  partsErrored: failReports.length,
}, null, 2));
process.exit(0);

function buildSandbox() {
  const element = (tag) => ({
    tagName: String(tag).toUpperCase(),
    style: {},
    attributes: new Map(),
    children: [],
    textContent: '',
    id: '',
    setAttribute(key, value) { this.attributes.set(key, value); },
    getAttribute(key) { return this.attributes.get(key) ?? null; },
    hasAttribute(key) { return this.attributes.has(key); },
    removeAttribute(key) { this.attributes.delete(key); },
    appendChild(child) { this.children.push(child); return child; },
    remove() {},
    addEventListener() {},
    removeEventListener() {},
    closest() { return null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    getBoundingClientRect() { return { x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 }; },
  });
  const documentElement = element('html');
  const head = element('head');
  const document = {
    documentElement,
    head,
    body: element('body'),
    visibilityState: 'visible',
    hidden: false,
    getElementById() { return null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    createElement(tag) { return element(tag); },
    addEventListener() {},
    removeEventListener() {},
    createTextNode(text) { return { textContent: text }; },
  };
  const log = (level) => (...args) => {
    const message = String(args[0] ?? '');
    if (message.startsWith('DSH_FAIRY_LOG ')) {
      try {
        reports.push({ level, ...JSON.parse(message.slice('DSH_FAIRY_LOG '.length)) });
      } catch { reports.push({ level, raw: message }); }
    }
  };
  const win = {
    __ModuleLoader__: { captured: undefined, load(definition) { this.captured = definition; } },
    document,
    devicePixelRatio: 1,
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener() {},
    removeEventListener() {},
    matchMedia() { return { matches: false, addEventListener() {}, removeEventListener() {} }; },
    requestAnimationFrame(fn) { return setTimeout(fn, 0); },
    cancelAnimationFrame() {},
    setTimeout, clearTimeout,
    getComputedStyle() { return { getPropertyValue() { return ''; } }; },
  };
  const sandbox = {
    console: { log: log('info'), info: log('info'), warn: log('warn'), error: log('error'), debug: log('info') },
    setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, Promise, Date, Math, JSON,
    document,
    navigator: { userAgent: 'node' },
    location: { href: 'http://127.0.0.1/' },
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    IntersectionObserver: class { observe() {} disconnect() {} },
    getComputedStyle() { return { getPropertyValue() { return ''; } }; },
    matchMedia() { return { matches: false, addEventListener() {}, removeEventListener() {} }; },
    requestAnimationFrame: win.requestAnimationFrame,
    cancelAnimationFrame: win.cancelAnimationFrame,
    performance: { now: () => Date.now() },
    process: { env: {} },
    fetch: async () => ({ ok: true, json: async () => ({}), text: async () => '' }),
    window: win,
  };
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  return sandbox;
}
