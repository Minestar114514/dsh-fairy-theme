// One-command health check for the Fairy plugin suite (the "doctor").
//
// Run this after every DSH Desktop update, before blaming the theme:
//   node build/verify.mjs            # full check (build artifacts + profile wiring)
//   node build/verify.mjs --build    # rebuild every artifact, run the merge test, then check
//
// It answers three questions:
//   1. Are the built client artifacts the ones we think we shipped? (compat markers,
//      single merged module, no stale settings namespaces)
//   2. Is the desktop profile actually wired to the shipped bundle? (manifest + patch layer)
//   3. Did the runtime change since the last successful sync? (last-runtime.json)
//
// A WARN on `runtime/*` means DSH moved: the client bundle still needs one of the
// APIs probed in build/compat-client.mjs, so re-check those probes before trusting the UI.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const suite = join(here, '..');
const packageOnly = process.argv.includes('--package-only');
const dshHome = process.env.DSH_HOME || join(process.env.USERPROFILE || process.env.HOME, '.dsh');
const profile = process.env.DSH_PROFILE_DIR || join(dshHome, 'profiles', 'desktop');
// Local runtime inspection is opt-in. Public build/package checks never assume
// where DSH Desktop is installed; set DSH_APP_DIR when running the local doctor.
const appDir = process.env.DSH_APP_DIR || '';

const results = [];
const add = (name, status, detail = '') => results.push({ name, status, detail });
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

// The shipped package is ONE bundle; the older packages are kept as sources and
// as the previous (still installable) layout.
const PRIMARY = ['dsh-fairy'];
const LEGACY = ['dsh-fairy-visual', 'dsh-balance-meter', 'dsh-model-balance'];

// `--build` only runs the checks. Rebuilding the three legacy source halves is an
// explicit opt-in (`--rebuild-halves`) because those halves are no longer the source
// of the shipped artifact: packages/dsh-fairy/lib/client.js is, and running the
// legacy merge over it deletes speak/voice-pack/ZZZ/dock. See merge-bundles.mjs.
const TEST_STEPS = [
  ['test-guard.mjs', 'host guard contract: loopback + Host validation, stream safety'],
  ['test-host-routes.mjs', 'mount every host route and prove the guard + input bounds'],
  ['test-merged-client.mjs', 'smoke-test the merged client'],
  ['test-package.mjs', 'check public package files, defaults and private-path leaks'],
];
const REBUILD_STEPS = [
  ['compat-client.mjs', 'rebuild fairy-visual client (compat layer) — legacy source half only'],
  ['patch-balance.mjs', 'rebuild balance-meter client (电量/电费/时段) — legacy source half only'],
];

if (process.argv.includes('--rebuild-halves')) {
  for (const [script, label] of REBUILD_STEPS) {
    try {
      execFileSync(process.execPath, [join(here, script)], { stdio: 'ignore' });
      add(`rebuild/${script}`, 'PASS', label);
    } catch (error) {
      add(`rebuild/${script}`, 'FAIL', String(error.message || error));
    }
  }
}

if (process.argv.includes('--build')) {
  for (const [script, label] of TEST_STEPS) {
    try {
      execFileSync(process.execPath, [join(here, script)], { stdio: 'ignore' });
      add(`build/${script}`, 'PASS', label);
    } catch (error) {
      add(`build/${script}`, 'FAIL', String(error.message || error));
    }
  }
}

// 1) Manifests: a bundle needs dsh.bundle.patch; a client half needs exports["./client"].
for (const name of [...PRIMARY, ...LEGACY]) {
  const dir = join(suite, 'packages', name);
  try {
    const manifest = readJson(join(dir, 'package.json'));
    const patch = join(dir, manifest.dsh?.bundle?.patch ?? 'cordis.patch.yml');
    if (!existsSync(patch)) throw new Error(`bundle patch missing: ${patch}`);
    if (manifest.dependencies && Object.keys(manifest.dependencies).length > 0) {
      throw new Error(`linked plugins must be dependency-free, found: ${Object.keys(manifest.dependencies).join(', ')}`);
    }
    if (manifest.dsh?.client && !manifest.exports?.['./client']) throw new Error('dsh.client without exports["./client"]');
    for (const locale of ['en.json', 'zh.json']) {
      const meta = readJson(join(dir, 'locale', locale)).meta;
      if (!meta?.title || !meta?.description) throw new Error(`locale ${locale} is missing meta.title/description`);
    }
    if (!existsSync(join(dir, 'icon.svg'))) throw new Error('icon.svg missing');
    add(`package/${name}`, 'PASS', `v${manifest.version}`);
  } catch (error) {
    add(`package/${name}`, 'FAIL', String(error.message || error));
  }
}

// 2) The shipped client module. packages/dsh-fairy/lib/client.js is the authoritative
//    source, so this asserts FEATURES, not just "three parts merged": the merged-only
//    modules (speak, voice-pack, dock, TTS settings) have no counterpart in the three
//    legacy halves and were silently deleted by the old build chain.
try {
  const code = readFileSync(join(suite, 'packages', 'dsh-fairy', 'lib', 'client.js'), 'utf8');
  new Function(code); // syntax gate
  const missing = [
    ['one loader registration', (code.match(/__ModuleLoader__\.load\(/g) || []).length === 1],
    ["module id 'dsh-fairy'", code.includes("id: 'dsh-fairy'")],
    ['three merged parts', (code.match(/__fairyCollect\("/g) || []).length === 3],
    ['visual part present', code.includes('apply: __fairyGuardedApply')],
    ['balance card part present', code.includes('sidebar.footer.action')],
    ['settings adaptor present', code.includes('function createFairySettingsScope')],
    ['guarded merged apply', code.includes('merged part apply failed')],
    ['single settings namespace', !code.includes('"fairy-visual";') && !code.includes('"fairy-identity";')],
    // ── merged-only features: a merge would delete these ──
    ['speak module region', code.includes('//#region src/client/speak.js')],
    ['voice-pack module region', code.includes('//#region src/client/voice-pack.js')],
    ['speak host route', code.includes('/dsh-fairy-speak')],
    ['tts service host route', code.includes('/dsh-fairy-tts')],
    ['voice pack host route', code.includes('/dsh-fairy-voice')],
    ['sidebar dock slot', code.includes('dsh-fairy-dock')],
    ['auto-read setting', code.includes('speakAutoRead')],
    ['tts service row', code.includes('TtsServiceRow')],
    ['speak settings section', code.includes('朗读服务状态') && code.includes('SpeakStatus')],
    ['ZZZ stylesheet', code.includes('--dsh-zzz-plate')],
    ['hero brand', code.includes('HOLLOW DEEP DIVE')],
  ].filter(([, ok]) => !ok).map(([label]) => label);
  // Byte length, not string length: the bundle carries CJK strings, so
  // code.length counts UTF-16 code units and under-reports the file size by ~18 KB.
  add('artifact/dsh-fairy client', missing.length ? 'FAIL' : 'PASS', missing.length ? `missing: ${missing.join(', ')}` : `${Buffer.byteLength(code, 'utf8')} bytes`);
} catch (error) {
  add('artifact/dsh-fairy client', 'FAIL', String(error.message || error));
}

// Legacy source halves: informational only. They are no longer the source of the
// shipped artifact and the documented chain does not reproduce it (the rebuilt visual
// half still carries the identity namespace removed in ae0a894).
try {
  const visual = readFileSync(join(suite, 'packages', 'dsh-fairy-visual', 'lib', 'client.js'), 'utf8');
  const balance = readFileSync(join(suite, 'packages', 'dsh-balance-meter', 'lib', 'client.js'), 'utf8');
  const problems = [
    ['visual compat layer', visual.includes('apply: __fairyGuardedApply')],
    ['balance 时段 row', balance.includes("children: '时段'")],
  ].filter(([, ok]) => !ok).map(([label]) => label);
  add('artifact/source-halves', problems.length ? 'WARN' : 'PASS', problems.length ? `missing: ${problems.join(', ')}` : 'legacy halves intact (not the shipped source)');
} catch (error) {
  add('artifact/source-halves', 'WARN', String(error.message || error));
}

// 3) Profile wiring: the single bundle selected, dependency recorded, no duplicate rows.
// This is a local-desktop doctor, not a requirement for public source archives.
if (!packageOnly) {
try {
  const manifest = readJson(join(profile, 'package.json'));
  const bundles = manifest.dsh?.profile?.bundles ?? [];
  const deps = manifest.dependencies ?? {};
  const missingBundles = PRIMARY.filter((name) => !bundles.includes(name));
  const unlinked = PRIMARY.filter((name) => {
    const value = String(deps[name] ?? '');
    return !value.startsWith('link:') && !value.startsWith('file:');
  });
  add('profile/bundles', missingBundles.length ? 'FAIL' : 'PASS', missingBundles.length ? `not selected: ${missingBundles.join(', ')}` : `${bundles.length} bundles, dsh-fairy selected`);
  add('profile/dependencies', unlinked.length ? 'FAIL' : 'PASS', unlinked.length ? `not recorded: ${unlinked.join(', ')}` : 'dsh-fairy recorded as a local link');
  const legacyEnabled = bundles.filter((name) => LEGACY.includes(name));
  add('profile/legacy-bundles', legacyEnabled.length ? 'WARN' : 'PASS', legacyEnabled.length ? `still enabled: ${legacyEnabled.join(', ')} — disable them once the single package is verified, or two client halves fight over the same slots` : 'single-package layout only');
} catch (error) {
  add('profile/wiring', 'FAIL', String(error.message || error));
}

try {
  const patch = readFileSync(join(profile, 'cordis.patch.yml'), 'utf8');
  // Only duplicate *insert* rows are a composition error. A root `- id: fairy`
  // override is the supported way to preserve the user's current settings and
  // must not be confused with a second bundle-owned insertion.
  const entries = patch.split(/^-(?= )/m).slice(1).map((entry) => `-${entry}`);
  const inserts = entries.filter((entry) => /^- insert:\s*$/m.test(entry));
  const duplicates = [...PRIMARY, ...LEGACY].filter((name) => inserts.some((entry) => new RegExp(`name:\\s*['"]?${name}(?:['"]?\\s*$)`, 'm').test(entry)));
  add('profile/patch-ownership', duplicates.length ? 'FAIL' : 'PASS', duplicates.length ? `duplicate inserted rows still present for ${duplicates.join(', ')}` : 'bundle rows only; user overrides allowed');
} catch (error) {
  add('profile/patch-ownership', 'FAIL', String(error.message || error));
}

// 4) Did the runtime move since the last recorded sync?
const readAppVersion = (relative) => {
  try {
    return readJson(join(appDir, relative)).version;
  } catch {
    return undefined;
  }
};
const desktopVersion = readAppVersion('package.json');
const runtimeVersion = readAppVersion('node_modules/@deepseek-ai/dsh/package.json');
let baseline;
try {
  baseline = readJson(join(suite, '.local', 'last-runtime.json'));
} catch {
  baseline = undefined;
}
add('runtime/desktop', baseline?.desktopVersion && baseline.desktopVersion !== desktopVersion ? 'WARN' : 'PASS', `now ${desktopVersion}, baseline ${baseline?.desktopVersion ?? 'n/a'}`);
add('runtime/harness', baseline?.runtimeVersion && baseline.runtimeVersion !== runtimeVersion ? 'WARN' : 'PASS', `now ${runtimeVersion}, baseline ${baseline?.runtimeVersion ?? 'n/a'}`);
}

const failed = results.filter((entry) => entry.status === 'FAIL');
const warned = results.filter((entry) => entry.status === 'WARN');
for (const entry of results) console.log(`${entry.status.padEnd(4)} ${entry.name}${entry.detail ? `  — ${entry.detail}` : ''}`);
console.log(`\n${failed.length === 0 ? 'OK' : 'BROKEN'}: ${results.length - failed.length}/${results.length} checks passed${warned.length ? `, ${warned.length} warning(s)` : ''}`);
if (failed.length === 0) {
  console.log('Next: reload the page (client halves) or restart DSH Desktop, then run');
  console.log('  node build/post-restart-check.mjs');
}
process.exitCode = failed.length === 0 ? 0 : 1;
