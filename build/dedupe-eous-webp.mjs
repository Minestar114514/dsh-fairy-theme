// One-shot codemod: hoist the duplicated webp data URI out of the Eous stylesheet.
//
// `runningEousCss` is a template literal holding three `data:image/webp;base64,...`
// payloads. Occurrence #1 and #3 are byte-identical (71,144 base64 chars each), so the
// bundle carries the same image twice. This hoists the shared payload into one module
// constant and replaces BOTH copies with an interpolation.
//
// Idempotent: re-running after a successful rewrite is a no-op.
import { readFileSync, writeFileSync } from 'node:fs';

const target = process.argv[2];
if (!target) {
  console.error('usage: node dedupe-eous-webp.mjs <path/to/client.js>');
  process.exit(2);
}

const source = readFileSync(target, 'utf8');
const lines = source.split('\n');

const CONST_NAME = 'EOUS_RUNNING_WEBP';
const MARKER = `var ${CONST_NAME} = `;
if (source.includes(MARKER)) {
  console.log(JSON.stringify({ ok: true, status: 'already-deduped' }));
  process.exit(0);
}

const at = lines.findIndex((line) => line.includes('runningEousCss = `'));
if (at < 0) {
  console.error('dedupe: runningEousCss assignment not found');
  process.exit(1);
}
const line = lines[at];
const URIS = [...line.matchAll(/data:image\/webp;base64,([A-Za-z0-9+/=]+)/g)];
if (URIS.length !== 3) {
  console.error(`dedupe: expected 3 webp URIs, found ${URIS.length}`);
  process.exit(1);
}
const [first, second, third] = URIS;
if (first[1] !== third[1]) {
  console.error('dedupe: occurrence 1 and 3 are no longer identical; refusing to rewrite');
  process.exit(1);
}
if (second[1] === first[1]) {
  console.error('dedupe: all three are identical; extend this script instead of guessing');
  process.exit(1);
}

// Replace copies #1 and #3, right-to-left so earlier offsets stay valid.
const replacement = `\${${CONST_NAME}}`;
let rewritten = line;
for (const occurrence of [third, first]) {
  rewritten = `${rewritten.slice(0, occurrence.index)}${replacement}${rewritten.slice(occurrence.index + occurrence[0].length)}`;
}

if (!rewritten.includes(second[0])) {
  console.error('dedupe: rewrite would drop the distinct payload; aborting');
  process.exit(1);
}
if (rewritten.includes(`data:image/webp;base64,${first[1]}`)) {
  console.error('dedupe: a shared copy survived the rewrite; aborting');
  process.exit(1);
}

const expectedDelta = 2 * (first[0].length - replacement.length);
if (line.length - rewritten.length !== expectedDelta) {
  console.error('dedupe: unexpected length delta');
  process.exit(1);
}

lines[at] = rewritten;
lines.splice(at, 0, `\tvar ${CONST_NAME} = ${JSON.stringify(first[0])};`);

const output = lines.join('\n');
if (output.includes('\r\n')) {
  console.error('dedupe: output must stay LF-only');
  process.exit(1);
}
writeFileSync(target, output, 'utf8');
const before = Buffer.byteLength(source, 'utf8');
const after = Buffer.byteLength(output, 'utf8');
console.log(JSON.stringify({
  ok: true,
  status: 'deduped',
  before,
  after,
  savedBytes: before - after,
  constName: CONST_NAME,
}, null, 2));
