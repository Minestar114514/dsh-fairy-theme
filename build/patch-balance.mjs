// Build the `dsh-balance-meter` client half from the staged pristine copy.
//
// Upstream's card shows `今日电量` / `今日估算`. The desktop customization is:
//   * labels shortened to 电量 / 电费 under the HDD theme,
//   * a fourth row 时段 (高峰时段 / 空闲时段) driven by `pricing.band`, which the
//     host half already returns (peak = Beijing Mon–Fri 09:00–12:00, 14:00–18:00).
// The 4-column grid that lays these out lives in the visual client's CSS override
// (`installFairyHddCssOverrides` in build/compat-client.mjs).
//
// History: this used to be `Fairy-Deploy/patch-balance.js`, which wrote straight
// into the profile copy. That file was never in version control, so rebuilding
// the package from the repo silently dropped the customization. It is a build
// step now: rebuild + assert every time.
//
// Usage:  node build/patch-balance.mjs
// Output: packages/dsh-balance-meter/lib/client.js

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const suite = join(here, '..');
const PRISTINE = join(suite, 'vendor', 'dsh-balance-meter-client.js');
const TARGET = join(suite, 'packages', 'dsh-balance-meter', 'lib', 'client.js');

const fail = (message) => {
  throw new Error(`patch-balance: ${message}`);
};

// Normalize checkout/archive line endings before applying exact source anchors.
let code = readFileSync(PRISTINE, 'utf8').replace(/\r\n/g, '\n');

const swaps = [
  [
    "const bandText = pricing?.band === 'peak' ? '峰时' : pricing?.band === 'offPeak' ? '谷时' : '未知时段';",
    "const bandText = pricing?.band === 'peak' ? '高峰时段' : pricing?.band === 'offPeak' ? '空闲时段' : '未知';",
    'band text',
  ],
  [
    "const dailyLabel = hddMode ? '今日电量' : '今日token';",
    "const dailyLabel = hddMode ? '电量' : 'token';",
    'daily label',
  ],
  [
    "jsxRuntime.jsxs('div', { style: row, children: [jsxRuntime.jsx('span', { style: label, children: '今日估算' }), jsxRuntime.jsx('span', { style: value, children: costText })] }, 'cost'),",
    "jsxRuntime.jsxs('div', { style: row, children: [jsxRuntime.jsx('span', { style: label, children: '电费' }), jsxRuntime.jsx('span', { style: value, children: costText })] }, 'cost'),",
    'cost label',
  ],
];

for (const [anchor, replacement, label] of swaps) {
  if (!code.includes(anchor)) fail(`anchor not found: ${label}`);
  code = code.replace(anchor, replacement);
}

const costRow = "jsxRuntime.jsxs('div', { style: row, children: [jsxRuntime.jsx('span', { style: label, children: '电费' }), jsxRuntime.jsx('span', { style: value, children: costText })] }, 'cost'),";
const bandRow = "jsxRuntime.jsxs('div', { style: row, children: [jsxRuntime.jsx('span', { style: label, children: '时段' }), jsxRuntime.jsx('span', { style: { ...value, color: pricing?.band === 'peak' ? 'var(--dsw-alias-label-warning, #ffb454)' : pricing?.band === 'offPeak' ? 'var(--dsw-alias-label-success, #5fd38d)' : undefined }, children: bandText })] }, 'band'),";
code = code.replace(costRow, `${costRow}\n            ${bandRow}`);

const assertions = [
  ['时段 row present', code.includes("children: '时段'")],
  ['电量 label present', code.includes("hddMode ? '电量' : 'token'")],
  ['电费 label present', code.includes("children: '电费'")],
  ['peak/off-peak text present', code.includes('高峰时段') && code.includes('空闲时段')],
  ['still one client module registration', (code.match(/window\.__ModuleLoader__\.load\(/g) || []).length === 1],
];
for (const [label, ok] of assertions) if (!ok) fail(`assertion failed: ${label}`);
new Function(code);

writeFileSync(TARGET, code, 'utf8');
console.log(JSON.stringify({ ok: true, pristine: PRISTINE, target: TARGET, bytes: code.length }, null, 2));
