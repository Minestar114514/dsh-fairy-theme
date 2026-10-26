// One-command health check for the Fairy plugin suite (the "doctor").
//
// Run this after every DSH Desktop update, before blaming the theme:
//   node build/verify.mjs            # full check (build artifacts + profile wiring)
//   node build/verify.mjs --build    # rebuild both client artifacts first, then check
//
// It answers three questions:
//   1. Are the built client artifacts the ones we think we shipped? (compat markers)
//   2. Is the desktop profile actually wired to these bundles? (manifest + patch layer)
//   3. Did the runtime change since the last successful sync? (last-runtime.json)
//
// A FAIL on `runtime/*` means DSH moved: the client bundle still needs one of the
// APIs in `compat-client.mjs`, so re-check those probes before trusting the UI.

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const suite = join(here, '..');
const repo = join(suite, '..', '..');
const dshHome = process.env.DSH_HOME || join(process.env.USERPROFILE || process.env.HOME, '.dsh');
const profile = process.env.DSH_PROFILE_DIR || join(dshHome, 'profiles', 'desktop');
const appDir = process.env.DSH_APP_DIR || 'E:/deepseek/DSH Desktop/resources/app';

const results = [];
const add = (name, status, detail = '') => results.push({ name, status, detail });
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

const readAppVersion = (relative) => {
  try {
    return readJson(join(appDir, relative)).version;
  } catch {
    return undefined;
  }
};

if (process.argv.includes('--build')) {
  for (const script of ['compat-client.mjs', 'patch-balance.mjs']) {
    try {
      execFileSync(process.execPath, [join(here, script)], { stdio: 'ignore' });
      add(`build/${script}`, 'PASS');
    } catch (error) {
      add(`build/${script}`, 'FAIL', String(error.message || error));
    }
  }
}

const packages = ['dsh-fairy-visual', 'dsh-fairy-identity', 'dsh-balance-meter', 'dsh-model-balance'];

// 1) Manifests: a bundle needs dsh.bundle.patch; a client half needs exports["./client"].
for (const name of packages) {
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

// 2) Built artifacts carry the adaptation markers, and the artifact is real script.
const visualClient = join(suite, 'packages', 'dsh-fairy-visual', 'lib', 'client.js');
const visualMarkers = [
  ['guarded apply', 'apply: __fairyGuardedApply'],
  ['settings adaptor', 'function createFairySettingsScope'],
  ['remote inject', 'inject: ["slots", "sessions", "remote", "remote.settings"]'],
  ['session DOM fallback', 'fairyCurrentSessionId(this.sessions)'],
  ['rebind observer', 'watchFairySessionBinding(controller)'],
  ['inert fallback', 'feature degrades to defaults'],
];
try {
  const code = readFileSync(visualClient, 'utf8');
  new Function(code); // syntax gate
  const missing = visualMarkers.filter(([, marker]) => !code.includes(marker)).map(([label]) => label);
  add('artifact/fairy-visual client', missing.length ? 'FAIL' : 'PASS', missing.length ? `missing: ${missing.join(', ')}` : `${code.length} bytes`);
} catch (error) {
  add('artifact/fairy-visual client', 'FAIL', String(error.message || error));
}

const balanceClient = join(suite, 'packages', 'dsh-balance-meter', 'lib', 'client.js');
try {
  const code = readFileSync(balanceClient, 'utf8');
  const missing = [
    ["时段 row", "children: '时段'"],
    ['电量 label', "hddMode ? '电量' : 'token'"],
    ['电费 label', "children: '电费'"],
  ].filter(([, marker]) => !code.includes(marker)).map(([label]) => label);
  add('artifact/balance-meter client', missing.length ? 'FAIL' : 'PASS', missing.length ? `missing: ${missing.join(', ')}` : `${code.length} bytes`);
} catch (error) {
  add('artifact/balance-meter client', 'FAIL', String(error.message || error));
}

// 3) Profile wiring: bundles selected, dependencies linked, no duplicate rows.
try {
  const manifest = readJson(join(profile, 'package.json'));
  const bundles = manifest.dsh?.profile?.bundles ?? [];
  const deps = manifest.dependencies ?? {};
  const missingBundles = packages.filter((name) => !bundles.includes(name));
  const unlinked = packages.filter((name) => !String(deps[name] ?? '').startsWith('link:') && !String(deps[name] ?? '').startsWith('file:'));
  if (missingBundles.length) add('profile/bundles', 'FAIL', `not selected: ${missingBundles.join(', ')}`);
  else add('profile/bundles', 'PASS', `${bundles.length} bundles`);
  if (unlinked.length) add('profile/dependencies', 'FAIL', `not recorded: ${unlinked.join(', ')}`);
  else add('profile/dependencies', 'PASS', 'all four recorded as local links');
} catch (error) {
  add('profile/wiring', 'FAIL', String(error.message || error));
}

try {
  const patch = readFileSync(join(profile, 'cordis.patch.yml'), 'utf8');
  const duplicates = packages.filter((name) => new RegExp(`name:\\s*['"]?${name}`).test(patch));
  add('profile/patch-ownership', duplicates.length ? 'FAIL' : 'PASS', duplicates.length ? `hand-written rows still present for ${duplicates.join(', ')} — the bundle owns them; a duplicate row is a composition error` : 'rows owned by bundles only');
} catch (error) {
  add('profile/patch-ownership', 'FAIL', String(error.message || error));
}

// 4) Did the runtime move since the last recorded sync?
const desktopVersion = readAppVersion('package.json');
const runtimeVersion = readAppVersion('node_modules/@deepseek-ai/dsh/package.json');
const baselineFile = join(repo, 'Fairy-Deploy', 'last-runtime.json');
let baseline;
try {
  baseline = readJson(baselineFile);
} catch {
  baseline = undefined;
}
add('runtime/desktop', baseline?.desktopVersion && baseline.desktopVersion !== desktopVersion ? 'WARN' : 'PASS', `now ${desktopVersion}, baseline ${baseline?.desktopVersion ?? 'n/a'}`);
add('runtime/harness', baseline?.runtimeVersion && baseline.runtimeVersion !== runtimeVersion ? 'WARN' : 'PASS', `now ${runtimeVersion}, baseline ${baseline?.runtimeVersion ?? 'n/a'}`);

const failed = results.filter((entry) => entry.status === 'FAIL');
const warned = results.filter((entry) => entry.status === 'WARN');
for (const entry of results) console.log(`${entry.status.padEnd(4)} ${entry.name}${entry.detail ? `  — ${entry.detail}` : ''}`);
console.log(`\n${failed.length === 0 ? 'OK' : 'BROKEN'}: ${results.length - failed.length}/${results.length} checks passed${warned.length ? `, ${warned.length} warning(s)` : ''}`);
if (failed.length === 0) {
  console.log('Next: restart DSH Desktop to load the built client halves, then check');
  console.log(`  ${join(process.env.APPDATA || '', 'DSH Desktop', 'logs')} with build/post-restart-check.mjs`);
}
process.exitCode = failed.length === 0 ? 0 : 1;
