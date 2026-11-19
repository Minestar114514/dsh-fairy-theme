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
const stubs = { react, 'react/jsx-runtime': { jsx: () => null, jsxs: () => null, Fragment: {} }, 'react-dom': { createPortal: () => null } };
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

// Regression: native <-> HDD must never clone or shake the whole application.
// The old capture path caused a synchronous layout storm in large plugin trees.
const modeClass = source.match(/\t\t\tclass ModeTransition \{[\s\S]*?(?=\t\t\tclass SessionTransition \{)/)?.[0] || '';
const modeTrigger = modeClass.match(/\t\t\t\ttrigger\(\) \{[\s\S]*?(?=\n\t\t\t\tdispose\(\) \{)/)?.[0] || '';
if (!modeTrigger.includes('transition.mode.fade') || !modeTrigger.includes('duration: 160')) throw new Error('lightweight mode fade missing');
if (/cloneNode|cloneFrame|shakeFrames|capturedFrame|addSlice|getBoundingClientRect/.test(modeTrigger)) throw new Error('mode trigger still uses expensive full-frame capture');

const slotCalls = [];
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
                mode: 'ling', customName: '', secondAssistant: '', household: [],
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
    register() { return () => {}; },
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

dispose();
console.log(JSON.stringify({
  ok: true,
  id: captured.id,
  slots: [...new Set(slotCalls)],
  describeCalls: describeCalls.length,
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
