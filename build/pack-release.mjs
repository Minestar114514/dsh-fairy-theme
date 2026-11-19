// Build the installable tarball and its SHA-256 sidecar without external tools.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const suite = join(here, '..');
const release = join(suite, 'release');
mkdirSync(release, { recursive: true });

// Windows cannot reliably spawn npm.cmd through execFile on every Node 22
// installation. Running npm-cli.js with the current Node is equivalent and also
// keeps the same runtime that just passed the build/tests.
const npmCli = process.env.npm_execpath || (process.platform === 'win32'
  ? join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js')
  : undefined);
const output = execFileSync(npmCli ? process.execPath : 'npm', [
  ...(npmCli ? [npmCli] : []),
  'pack', './packages/dsh-fairy', '--pack-destination', './release', '--json',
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
const manifest = {
  name: item.id || 'dsh-fairy',
  version: item.version,
  filename,
  bytes: bytes.length,
  sha256,
  files: item.files?.length,
  createdAt: new Date().toISOString(),
};
writeFileSync(join(release, 'release-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log(JSON.stringify(manifest, null, 2));
