// Build the installable tarball and its SHA-256 sidecar without external tools.
//
// ── why this stages the package instead of packing in place ──────────────────────
//
// The npm name `dsh-fairy` is already taken on the public registry (only `0.0.1`,
// maintainer `dushaobindoudou`, published 2026-09-10), so the public release must ship
// under a free name. The repository keeps `dsh-fairy`, because that is the identity the
// live Desktop profile is wired to (`dependencies["dsh-fairy"]: link:…` and
// `dsh.profile.bundles`). Renaming the working tree would change the client module id —
// DSH derives it from the package name (`graphRow(packageName, …)`) — and the running
// theme would stop matching until Desktop was restarted.
//
// So the rename happens only here, in a throwaway staging directory:
//
//   packages/dsh-fairy/  ──copy──▶  <temp>/<PUBLISH_NAME>/  ──npm pack──▶  release/
//
// Every identity occurrence is rewritten in the copy: package.json `name`, the loader
// row `name` in cordis.patch.yml, `export const name` in lib/index.js, the
// `__ModuleLoader__.load({ id })` and `module.exports.name` in lib/client.js, and the
// diagnostics module label. The host/config namespace (`fairy`) is a separate value and
// is deliberately left alone: it is the settings row id, not the package name.
//
// Verify what actually shipped with:  node build/verify-release.mjs
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const suite = join(here, '..');
const release = join(suite, 'release');
const source = join(suite, 'packages', 'dsh-fairy');

/** Repository identity (what the live profile is wired to). */
const REPO_NAME = 'dsh-fairy';
/** Published npm identity. `dsh-fairy` is taken on the public registry. */
const PUBLISH_NAME = process.env.FAIRY_PUBLISH_NAME || 'dsh-fairy-theme';

mkdirSync(release, { recursive: true });

/** Files whose bytes carry the package identity, and how each spells it. */
const IDENTITY_EDITS = [
  ['package.json', (text) => text.replace(`"name": "${REPO_NAME}"`, `"name": "${PUBLISH_NAME}"`)],
  ['cordis.patch.yml', (text) => text.replace(`name: '${REPO_NAME}'`, `name: '${PUBLISH_NAME}'`)],
  ['lib/index.js', (text) => text
    .replace(`export const name = '${REPO_NAME}';`, `export const name = '${PUBLISH_NAME}';`)
    .replace(`createFairyDiagnostics('${REPO_NAME}')`, `createFairyDiagnostics('${PUBLISH_NAME}')`)],
  ['lib/client.js', (text) => text
    .replace(`id: '${REPO_NAME}',`, `id: '${PUBLISH_NAME}',`)
    .replace(`name: '${REPO_NAME}' };`, `name: '${PUBLISH_NAME}' };`)],
];

const staging = mkdtempSync(join(tmpdir(), 'fairy-pack-'));
const staged = join(staging, PUBLISH_NAME);
try {
  // `node_modules` never ships: the package is dependency-free by contract.
  cpSync(source, staged, {
    recursive: true,
    filter: (path) => !path.includes(`${join(source, 'node_modules')}`),
  });

  for (const [relative, edit] of IDENTITY_EDITS) {
    const file = join(staged, relative);
    const before = readFileSync(file, 'utf8');
    const after = edit(before);
    if (after === before) throw new Error(`pack-release: identity rewrite had no effect on ${relative}`);
    writeFileSync(file, after, 'utf8');
  }

  // Guard: the staged copy must not still claim the taken name anywhere that matters.
  const manifest = JSON.parse(readFileSync(join(staged, 'package.json'), 'utf8'));
  if (manifest.name !== PUBLISH_NAME) throw new Error(`pack-release: staged name is ${manifest.name}`);
  const patch = readFileSync(join(staged, 'cordis.patch.yml'), 'utf8');
  if (!patch.includes(`name: '${PUBLISH_NAME}'`)) throw new Error('pack-release: loader row was not renamed');
  const client = readFileSync(join(staged, 'lib/client.js'), 'utf8');
  if (!client.includes(`id: '${PUBLISH_NAME}',`)) throw new Error('pack-release: client module id was not renamed');
  if (client.includes(`id: '${REPO_NAME}',`)) throw new Error('pack-release: client module still registers the repository id');

  // Windows cannot reliably spawn npm.cmd through execFile on every Node 22
  // installation. Running npm-cli.js with the current Node is equivalent and also
  // keeps the same runtime that just passed the build/tests.
  const npmCli = process.env.npm_execpath || (process.platform === 'win32'
    ? join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js')
    : undefined);
  const output = execFileSync(npmCli ? process.execPath : 'npm', [
    ...(npmCli ? [npmCli] : []),
    'pack', staged, '--pack-destination', release, '--json',
  ], {
    cwd: suite,
    encoding: 'utf8',
    windowsHide: true,
  });
  const report = JSON.parse(output);
  const item = Array.isArray(report) ? report[0] : report;
  if (!item?.filename) throw new Error('npm pack returned no tarball filename');
  const filename = item.filename;
  const bytes = readFileSync(join(release, filename));
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  writeFileSync(join(release, `${filename}.sha256`), `${sha256}  ${filename}\n`, 'utf8');
  const record = {
    name: `${PUBLISH_NAME}@${item.version}`,
    publishName: PUBLISH_NAME,
    repoName: REPO_NAME,
    version: item.version,
    filename,
    bytes: bytes.length,
    sha256,
    files: item.files?.length,
    createdAt: new Date().toISOString(),
  };
  writeFileSync(join(release, 'release-manifest.json'), `${JSON.stringify(record, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify(record, null, 2));
} finally {
  rmSync(staging, { recursive: true, force: true });
}
