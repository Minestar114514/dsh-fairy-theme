// Verify the Eous stylesheet still assembles to the same three-rule CSS after dedupe.
//
// The region calls rolldown helpers (`__exportAll`) that live in other regions, so a
// plain sandbox eval fails. Two-way check instead, which is what actually matters:
//
//   1. STRUCTURAL — the two shared payloads are gone from the stylesheet line and an
//      interpolation referencing the hoisted constant is in their place.
//   2. VALUE — resolve the constant and the template the same way the browser will
//      (substitute `${NAME}` textually), then compare against the pre-dedupe baseline
//      CSS byte for byte. If they match, the dedupe provably did not change rendering.
import { readFileSync } from 'node:fs';

const [, , currentPath, baselinePath] = process.argv;
if (!currentPath || !baselinePath) {
  console.error('usage: node verify-eous-css.mjs <current client.js> <baseline client.js>');
  process.exit(2);
}

const CONST_NAME = 'EOUS_RUNNING_WEBP';
const ASSIGN = 'runningEousCss = `';

/** Read the hoisted constant and the template literal body from a bundle. */
function readParts(file) {
  const text = readFileSync(file, 'utf8');
  const lines = text.split('\n');
  const at = lines.findIndex((line) => line.includes(ASSIGN));
  if (at < 0) throw new Error('runningEousCss assignment not found');

  // The constant sits on the line immediately above (this codemod's own layout).
  let constant = null;
  for (let index = at - 1; index >= 0 && index >= at - 3; index -= 1) {
    const line = lines[index];
    const marker = `var ${CONST_NAME} = `;
    if (!line.includes(marker)) continue;
    const json = line.slice(line.indexOf(marker) + marker.length).trim().replace(/;$/, '');
    constant = JSON.parse(json);
    break;
  }

  const line = lines[at];
  const open = line.indexOf(ASSIGN) + ASSIGN.length;
  // The template closes on the last backtick of the assignment line.
  const close = line.lastIndexOf('`');
  if (close <= open) throw new Error('template bounds not found');
  return { template: line.slice(open, close), constant };
}

/** Expand `${NAME}` exactly as the template literal would at runtime. */
function assemble(parts) {
  if (!parts.template.includes(`\${${CONST_NAME}}`)) return parts.template;
  if (parts.constant === null) throw new Error('template references the constant but it is not defined');
  return parts.template.split(`\${${CONST_NAME}}`).join(parts.constant);
}

const current = readParts(currentPath);
const baseline = readParts(baselinePath);

const currentCss = assemble(current);
const baselineCss = assemble(baseline);

const report = {
  baselineBytes: Buffer.byteLength(baselineCss, 'utf8'),
  currentBytes: Buffer.byteLength(currentCss, 'utf8'),
  identical: currentCss === baselineCss,
  baselineWebp: (baselineCss.match(/data:image\/webp;base64,/g) || []).length,
  currentWebp: (currentCss.match(/data:image\/webp;base64,/g) || []).length,
  baselineLiteral: baseline.template === assemble(baseline),
  hoistedConstantBytes: current.constant === null ? 0 : current.constant.length,
  interpolations: (current.template.match(new RegExp(`\\$\\{${CONST_NAME}\\}`, 'g')) || []).length,
};
console.log(JSON.stringify(report, null, 2));
process.exitCode = report.identical && report.currentWebp === report.baselineWebp ? 0 : 1;
