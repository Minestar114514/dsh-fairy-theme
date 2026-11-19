// Post-restart self-check: did the Fairy plugin suite come up healthy?
//
// Run this right after DSH Desktop has restarted (or right after a page reload,
// for the client half):
//
//   node build/post-restart-check.mjs            # inspect today's logs
//   node build/post-restart-check.mjs --record   # also record versions as the new baseline
//
// It reads the tail of the host and renderer logs and looks for the markers the
// suite emits: the two host `apply()` info lines, plugin-import failures, a
// renderer boot failure (the thing that drops DSH into safe mode), and any
// `DSH_FAIRY_LOG` error coming from the client compatibility layer.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const suite = join(here, '..');
const logRoot = process.env.DSH_DESKTOP_LOG_DIR || join(process.env.APPDATA || '', 'DSH Desktop', 'logs');
const appDir = process.env.DSH_APP_DIR || '';

const today = new Date();
const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
const logFiles = [
  join(logRoot, 'host', `dsh-${stamp}.log`),
  join(logRoot, `dsh-${stamp}.log`),
  join(logRoot, `dsh-${stamp}.error.log`),
];

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

function tail(file, lines = 4000) {
  if (!existsSync(file)) return undefined;
  const all = readFileSync(file, 'utf8').split('\n');
  return all.slice(Math.max(0, all.length - lines)).join('\n');
}

const checks = [];
const add = (name, status, detail = '') => checks.push({ name, status, detail });

const host = tail(logFiles[0]) ?? '';
const renderer = [tail(logFiles[1]), tail(logFiles[2])].filter(Boolean).join('\n');

if (!host && !renderer) {
  console.log(`No logs found under ${logRoot} for ${stamp}. Start DSH Desktop once, then rerun.`);
  process.exitCode = 2;
} else {
  const hostLines = host.split('\n');
  // Only judge errors from the latest successful activation onwards: the log file
  // accumulates every start of the day, so yesterday's/morning's failures would
  // otherwise be reported forever.
  const activation = /fairy host: single-row suite active|fairy-visual host: client half/;
  let activatedAt = 0;
  for (let index = hostLines.length - 1; index >= 0; index -= 1) {
    if (activation.test(hostLines[index])) {
      activatedAt = index;
      break;
    }
  }
  const hostSinceActivation = hostLines.slice(activatedAt).join('\n');

  const hostPatterns = [
    // The single-package layout logs one line; keep the old two-package markers as a
    // fallback so the check still works if someone rolls back to the 4-bundle layout.
    ['host/fairy apply', activation, 'PASS'],
  ];
  for (const [name, pattern] of hostPatterns) {
    add(name, pattern.test(host) ? 'PASS' : 'FAIL', pattern.test(host) ? '' : 'marker not found in the host log — the row did not activate');
  }

  const badHost = [
    ['host/duplicate-loader-entry', /duplicate loader entry id/],
    ['host/plugin-import-failure', /failed to import/],
    ['host/unresolved-root', /host-resolved-root-include.*ENOENT/],
  ];
  for (const [name, pattern] of badHost) {
    const hit = pattern.test(hostSinceActivation);
    add(name, hit ? 'FAIL' : 'PASS', hit ? 'error line after the latest activation' : '');
  }

  const bootFailed = /renderer boot failed/i.test(renderer);
  add('renderer/boot', bootFailed ? 'FAIL' : 'PASS', bootFailed ? 'renderer boot failed — DSH may have entered safe mode' : 'no boot failure recorded');

  const fairyClientErrors = (renderer.match(/DSH_FAIRY_LOG [^\n]*"level":"error"[^\n]*/g) || []).slice(-3);
  add('client/compat-layer', fairyClientErrors.length ? 'WARN' : 'PASS', fairyClientErrors.length ? `client layer logged ${fairyClientErrors.length} error(s); the page still booted, so features degraded` : 'no client-layer errors');

  const desktopVersion = existsSync(join(appDir, 'package.json')) ? readJson(join(appDir, 'package.json')).version : 'unknown';
  const runtimeVersion = existsSync(join(appDir, 'node_modules/@deepseek-ai/dsh/package.json'))
    ? readJson(join(appDir, 'node_modules/@deepseek-ai/dsh/package.json')).version
    : 'unknown';
  add('runtime/versions', 'PASS', `DSH Desktop ${desktopVersion}, harness ${runtimeVersion}`);

  for (const entry of checks) console.log(`${entry.status.padEnd(4)} ${entry.name}${entry.detail ? `  — ${entry.detail}` : ''}`);
  const failed = checks.filter((entry) => entry.status === 'FAIL');
  console.log(`\n${failed.length === 0 ? 'HEALTHY' : 'DEGRADED'}: ${checks.length - failed.length}/${checks.length} checks passed`);

  if (process.argv.includes('--record')) {
    const baseline = { desktopVersion, runtimeVersion, recordedAt: new Date().toISOString(), source: 'post-restart-check' };
    mkdirSync(join(suite, '.local'), { recursive: true });
    writeFileSync(join(suite, '.local', 'last-runtime.json'), `${JSON.stringify(baseline, null, 2)}\n`, 'utf8');
    console.log(`Recorded baseline: DSH Desktop ${desktopVersion} / harness ${runtimeVersion}`);
  }
  process.exitCode = failed.length === 0 ? 0 : 1;
}
