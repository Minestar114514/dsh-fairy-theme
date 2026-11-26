// LEGACY BOOTSTRAP MERGE — read this before running it.
//
// Historically the single `dsh-fairy` package was produced by merging three source
// halves (`dsh-fairy-visual` + `dsh-balance-meter` + `dsh-model-balance`) into one
// client module, because DSH derives one client module per package.
//
// That is no longer true of the shipped artifact. `packages/dsh-fairy/lib/client.js`
// is now the AUTHORITATIVE SOURCE: speak.js (朗读回复), voice-pack.js (语音包),
// the ZZZ stylesheet, the sidebar dock and the TTS settings UI were written directly
// into the merged file and have no counterpart in the three halves. Re-running the
// merge silently deletes all of them.
//
// Measured on 2026-11-26 against the v1.2.5 tree:
//   merged artifact : 900,205 B   (58 //#region blocks)
//   fresh merge     : 572,243 B   (56 blocks — `src/client/speak.js` and
//                                  `src/client/voice-pack.js` gone,
//                                  `style.js` −230,750 B, `index.js` −46,953 B)
// and the full documented chain (compat-client → patch-balance → merge) does not even
// finish: the rebuilt visual half still carries the identity namespace that
// `ae0a894` removed, so the merge fails its own `no old identity namespace` assert.
//
// Therefore:
//   node build/merge-bundles.mjs            dry-run: report exactly what would be lost, write nothing
//   node build/merge-bundles.mjs --stdout   print the would-be merge to stdout, write nothing
//   node build/merge-bundles.mjs --force    legacy behaviour: overwrite the artifact (destructive)
//
// This script is deliberately NOT part of `verify.mjs --build`, `npm run build` or the
// release workflow. Keep it that way: a release must never rebuild the artifact.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const suite = join(here, '..');
const pkg = join(suite, 'packages');
const TARGET = join(pkg, 'dsh-fairy', 'lib', 'client.js');
const MERGED_ID = 'dsh-fairy';
const MERGED_NAMESPACE = 'fairy';

const argv = process.argv.slice(2);
const FORCE = argv.includes('--force');
const STDOUT = argv.includes('--stdout');

const PARTS = [
  {
    label: 'visual',
    file: join(pkg, 'dsh-fairy-visual', 'lib', 'client.js'),
    rewrite: [
      // Both settings namespaces collapse onto the single row namespace.
      [/(SETTINGS_NAMESPACE = )"fairy-visual";/g, `$1"${MERGED_NAMESPACE}";`],
    ],
  },
  { label: 'balance-meter', file: join(pkg, 'dsh-balance-meter', 'lib', 'client.js'), rewrite: [] },
  { label: 'model-balance', file: join(pkg, 'dsh-model-balance', 'lib', 'client.js'), rewrite: [] },
];

/**
 * Features that exist only in the merged artifact, never in the source halves.
 * A merge that drops any of these is refused unless --force was passed.
 */
const MERGED_ONLY_FEATURES = [
  ['朗读回复路由 /dsh-fairy-speak', '/dsh-fairy-speak'],
  ['语音服务路由 /dsh-fairy-tts', '/dsh-fairy-tts'],
  ['语音包路由 /dsh-fairy-voice', '/dsh-fairy-voice'],
  ['侧边栏 dock 槽位', 'dsh-fairy-dock'],
  ['自动朗读设置项', 'speakAutoRead'],
  ['TTS 服务行组件', 'TtsServiceRow'],
  ['朗读设置分区标题', 'Fairy 朗读回复'],
];

/** @region blocks the shipped artifact carries that the halves cannot reproduce. */
const MERGED_ONLY_REGIONS = ['src/client/speak.js', 'src/client/voice-pack.js'];

const fail = (message) => {
  throw new Error(`merge-bundles: ${message}`);
};

/** Lift the factory body out of a `__ModuleLoader__.load({...})` bundle. */
function factoryBody(label, source) {
  // Input halves may come from LF or CRLF checkouts; the merged artifact is LF.
  source = source.replace(/\r\n/g, '\n');
  const marker = 'factory: (require) => {';
  const at = source.indexOf(marker);
  if (at < 0) fail(`${label}: factory marker not found`);
  if ((source.match(/__ModuleLoader__\.load\(/g) || []).length !== 1) fail(`${label}: expected exactly one load() call`);
  let body = source.slice(at + marker.length);
  const tail = '\n  },\n});';
  const end = body.lastIndexOf(tail);
  if (end < 0) fail(`${label}: closing tail not found`);
  const rest = body.slice(end + tail.length).trim();
  if (rest !== '') fail(`${label}: unexpected trailing content ${JSON.stringify(rest.slice(0, 60))}`);
  body = body.slice(0, end);
  if (!body.includes('module.exports = {') && !body.includes('exports.apply =')) fail(`${label}: body does not export apply`);
  return body;
}

const chunks = [];
for (const part of PARTS) {
  if (!existsSync(part.file)) fail(`${part.label}: source half missing at ${part.file}`);
  let body = factoryBody(part.label, readFileSync(part.file, 'utf8'));
  for (const [pattern, replacement] of part.rewrite) {
    const hits = (body.match(pattern) || []).length;
    if (hits !== 1) fail(`${part.label}: expected 1 namespace rewrite, matched ${hits}`);
    body = body.replace(pattern, replacement);
  }
  chunks.push(
    `    __fairyCollect(${JSON.stringify(part.label)}, () => (function (require) {\n${body}\n    })(require));`,
  );
}

const inject = ['slots', 'sessions', 'connection', 'remote', 'remote.settings'];

const code = `// dsh-fairy — merged client half (generated by build/merge-bundles.mjs; do not edit).
//
// Parts, in order: Fairy visual theme, balance footer card, model-balance collector.
// Each part is evaluated in its own scope and applied inside its own try/catch, so a
// part that breaks on a later DSH runtime degrades alone. Settings live in the single
// namespace "${MERGED_NAMESPACE}" (the loader row id), declared by the package Config.
window.__ModuleLoader__.load({
  id: '${MERGED_ID}',
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    const __fairyParts = [];
    const __fairyReport = (level, message, detail) => {
      try {
        (level === 'error' ? console.error : console.warn)('DSH_FAIRY_LOG ' + JSON.stringify({ level, message, detail: detail || undefined }));
        if (typeof document !== 'undefined' && document.documentElement) document.documentElement.setAttribute('data-dsh-fairy-' + level, String(message).slice(0, 180));
      } catch (ignored) { void ignored; }
    };
    const __fairyCollect = (label, build) => {
      try {
        const part = build();
        if (part && typeof part === 'object') __fairyParts.push({ label, part });
        else __fairyReport('warn', 'merged part produced no exports', label);
      } catch (error) {
        __fairyReport('error', 'merged part failed to initialise', label + ': ' + (error && error.message));
      }
    };
${chunks.join('\n')}

    const inject = ${JSON.stringify(inject)};

    function apply(ctx) {
      const disposers = [];
      for (const { label, part } of __fairyParts) {
        try {
          const result = typeof part.apply === 'function' ? part.apply(ctx) : undefined;
          if (typeof result === 'function') disposers.push(result);
        } catch (error) {
          // One part throwing must not stop the other parts or the renderer boot.
          __fairyReport('error', 'merged part apply failed', label + ': ' + (error && error.message));
        }
      }
      return () => {
        for (const dispose of disposers) {
          try { dispose(); } catch (error) { void error; }
        }
      };
    }

    module.exports = { apply, inject, name: '${MERGED_ID}' };
    return module.exports;
  },
});
`;

// Syntax gate before anything else touches the disk.
new Function(code);

const assertions = [
  ['single module registration', (code.match(/__ModuleLoader__\.load\(/g) || []).length === 1],
  ['module id', code.includes(`id: '${MERGED_ID}'`)],
  ['three parts collected', (code.match(/__fairyCollect\("/g) || []).length === 3],
  ['merged namespace literal', code.includes(`"${MERGED_NAMESPACE}";`)],
  ['no old visual namespace', !code.includes('"fairy-visual";')],
  ['guarded visual apply kept', code.includes('apply: __fairyGuardedApply')],
  ['balance card kept', code.includes('sidebar.footer.action')],
];
for (const [label, ok] of assertions) if (!ok) fail(`assertion failed: ${label}`);

// ── guard: never destroy features the halves cannot reproduce ──────────────────
const existing = existsSync(TARGET) ? readFileSync(TARGET, 'utf8') : '';
const byteLength = (text) => Buffer.byteLength(text, 'utf8');
const lostFeatures = existing
  ? MERGED_ONLY_FEATURES.filter(([, marker]) => existing.includes(marker) && !code.includes(marker)).map(([label]) => label)
  : [];
const lostRegions = existing
  ? MERGED_ONLY_REGIONS.filter((region) => existing.includes(`//#region ${region}`) && !code.includes(`//#region ${region}`))
  : [];
const destructive = lostFeatures.length > 0 || lostRegions.length > 0;

if (STDOUT) {
  process.stdout.write(code);
  process.exit(0);
}

if (destructive && !FORCE) {
  console.log(JSON.stringify({
    ok: false,
    refused: 'this merge would delete features that only exist in the merged artifact',
    target: TARGET,
    targetBytes: byteLength(existing),
    mergeBytes: byteLength(code),
    lostFeatures,
    lostRegions,
    remedy: [
      'packages/dsh-fairy/lib/client.js is the authoritative source — edit it directly.',
      'This script is legacy bootstrap only and is not part of build, verify or release.',
      'Pass --force only when you intend to discard the features listed above.',
    ],
  }, null, 2));
  process.exitCode = 1;
} else {
  writeFileSync(TARGET, code, 'utf8');
  console.log(JSON.stringify({
    ok: true,
    forced: destructive && FORCE,
    ...(destructive ? { destroyedFeatures: lostFeatures, destroyedRegions: lostRegions } : {}),
    target: TARGET,
    bytes: byteLength(code),
    parts: PARTS.map((part) => part.label),
    inject,
  }, null, 2));
}
