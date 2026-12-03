// Public-package release gate. This uses only files inside a clean clone.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const suite = join(here, '..');
const pkg = join(suite, 'packages', 'dsh-fairy');
const manifest = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8'));

assert.equal(manifest.name, 'dsh-fairy');
assert.notEqual(manifest.private, true, 'public package must not be private');
assert.equal(manifest.license, 'MIT AND Apache-2.0');
assert.equal(manifest.main, './lib/index.js');
assert.equal(manifest.exports?.['./client'], './lib/client.js');
assert.ok(manifest.engines?.dsh, 'declare the tested DSH compatibility range');
// Market listings show the source repository and support links; a bare package reads as
// unattributed. These four were all missing before the 1.2.6 audit.
for (const field of ['homepage', 'repository', 'bugs', 'publishConfig']) {
  assert.ok(manifest[field], `published manifest must declare ${field}`);
}
assert.equal(manifest.publishConfig?.access, 'public');
assert.equal(manifest.repository?.type, 'git');

const required = [
  'lib/index.js', 'lib/client.js', 'lib/diagnostics.js',
  'host/balance.js', 'host/model-balance.js',
  'host/voice-pack.js', 'host/speak.js', 'host/tts-service.js', 'host/guard.js',
  'cordis.patch.yml',
  'locale/en.json', 'locale/zh.json', 'icon.svg',
  'README.md', 'CHANGELOG.md', 'FONT-LICENSES.md', 'LICENSE', 'NOTICE',
  'licenses/Apache-2.0.txt', 'licenses/Fairy-DSH-NOTICE.txt', 'licenses/ZZZ-theme-MIT.txt',
];
for (const file of required) assert.ok(existsSync(join(pkg, file)), `missing package file: ${file}`);
// `files` must actually publish what the runtime needs; a missing entry ships a package
// whose lib/index.js cannot resolve its own imports.
for (const file of required) {
  if (file.startsWith('licenses/')) {
    assert.ok(manifest.files.includes('licenses/*.txt'), 'licenses must be published');
    continue;
  }
  if (file.startsWith('locale/')) {
    assert.ok(manifest.files.includes('locale/*.json'), 'locale must be published');
    continue;
  }
  assert.ok(manifest.files.includes(file), `${file} must be listed in package.json files`);
}
// Every runtime host module the client half imports must also be in `files`,
// or the tarball ships a package whose lib/index.js cannot resolve its imports.
const hostFiles = readdirSync(join(pkg, 'host')).filter((name) => name.endsWith('.js'));
for (const name of hostFiles) {
  assert.ok(required.includes(`host/${name}`), `host/${name} is imported but not listed in package files`);
}
for (const file of ['fairy-visual-client.js', 'dsh-balance-meter-client.js', 'client-diagnostics.cjs', 'zzz-watermark.png']) {
  assert.ok(existsSync(join(suite, 'vendor', file)), `missing vendored build input: ${file}`);
}
assert.ok(existsSync(join(suite, 'build', 'zzz-theme.mjs')), 'missing static ZZZ skin source');
const zzzSource = readFileSync(join(suite, 'build', 'zzz-theme.mjs'), 'utf8');
assert.doesNotMatch(zzzSource, /requestAnimationFrame\s*\(|getContext\s*\(|OffscreenCanvas|addEventListener\s*\(\s*['"](?:mouse|pointer)move/, 'static ZZZ skin must not add dynamic background code');
assert.ok(zzzSource.includes('--dsw-specific-menu:#f7f5ee'), 'light menu must keep a light surface');
assert.ok(zzzSource.includes('--dsh-sidebar-board-color:#e6e2d6'), 'light sidebar palette missing');
assert.ok(zzzSource.includes('[class*="_centerCol"]') && zzzSource.includes('background-color:#131313'), 'shell centre column must be painted');
assert.ok(zzzSource.includes('[data-slot="main.conversation"] > [class*="_root"]') && zzzSource.includes('background-color:transparent!important'), 'opaque conversation root must reveal the watermark');
assert.ok(zzzSource.includes('--dsh-zzz-watermark') && zzzSource.includes('auto 40vh') && zzzSource.includes('background-position:50% 46%'), 'static ZZZ watermark must be painted on the shell centre plane');
// Performance: the body fills the viewport and never scrolls, so a
// viewport-fixed background paints exactly like the default while forcing Chrome
// to keep a fixed background layer and re-composite it. Only the sidebar board
// (a narrow left column, where fixed vs element-relative watermark placement
// differ) must keep background-attachment:fixed.
const bodyRule = zzzSource.slice(zzzSource.indexOf('html[data-dsh-fairy-visual] body{'), zzzSource.indexOf('html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] body{'));
assert.ok(!bodyRule.includes('background-attachment:fixed'), 'body rule must not keep a viewport-fixed background layer');
assert.ok(/\[data-dsh-fairy-sidebar-layer="true"\][^{]*\{[^}]*background-attachment:fixed/.test(zzzSource), 'sidebar board must keep its viewport-fixed watermark placement');
// The asset ships the ZZ glyph only: the wordmark lines (绝·区·零, ZENLESS ZONE
// ZERO) were cropped out at the user's request, so the aspect ratio is the guard
// that the text bands never come back through a careless asset swap.
const watermarkSize = (() => {
  const bytes = readFileSync(join(suite, 'vendor', 'zzz-watermark.png'));
  if (bytes.toString('ascii', 1, 4) !== 'PNG') throw new Error('watermark must be a PNG');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
})();
assert.ok(watermarkSize.height <= 460, `watermark must contain the glyph only, got height ${watermarkSize.height}`);
assert.ok(watermarkSize.width < watermarkSize.height, `watermark must be the portrait glyph, got ${watermarkSize.width}x${watermarkSize.height}`);
assert.ok(zzzSource.includes('--dsh-zzz-weave-size:6px 6px,6px 6px,6px 6px,6px 6px'), 'four-layer 6px halftone sizing missing');
assert.ok(zzzSource.includes('[data-dsh-fairy-composer-material="true"]{visibility:hidden!important}'), 'old composer material must be hidden without removing its measured DOM');
assert.ok(zzzSource.includes('--dsh-zzz-green:#00cc0c') && zzzSource.includes(':focus-within::after'), 'ZZZ composer focus ring and send disc missing');
assert.ok(zzzSource.includes('[role="treeitem"][aria-selected="true"]') && zzzSource.includes('[class*="_selected"]'), 'selected session row must be restyled, not left on the host blue-grey');
// The selected row sits flush with the scrolling tree's clip edge. An OUTER ring
// (box-shadow 0 0 0 1.5px) had its left and right sides clipped away by the
// container's overflow-x, leaving black capping on the top/bottom arcs only - the
// yellow plate looked like it was missing its left and right edges.
assert.ok(zzzSource.includes('box-shadow:inset 0 0 0 1.5px #000000!important'), 'selected row ring must be inset so overflow clipping cannot eat its sides');
assert.ok(!/box-shadow:0 0 0 1\.5px #000000/.test(zzzSource), 'selected row must not use an outer ring that the scroll container clips');
assert.ok(zzzSource.includes('[class*="_panelRow"]'), 'sidebar nav rows must be restyled');
assert.ok(zzzSource.includes('border:var(--dsh-zzz-frame) solid #3a3a3a!important') && zzzSource.includes('border-radius:22px!important'), 'history container must reuse the composer frame');
assert.ok(zzzSource.includes('margin-right:0!important') && zzzSource.includes('margin-left:0!important'), 'history container must sit flush with the sidebar content inset, not overhang it');
assert.ok(zzzSource.includes('[class*="_fade"]') && zzzSource.includes('linear-gradient(rgba(27,27,27,0),#1b1b1b)'), 'list fade must end on the card paper colour, not a lighter stale tone');
// A stale fade endpoint sat brighter than the card and rendered as a square patch
// over the frame's rounded corner - the corner must stay rounded.
// The corners stay round via padding-box, NOT via clipping the card: overflow:hidden
// on the container disabled the history list's scrolling. The scroll container must
// keep overflow-y:auto and the card must not clip it.
assert.ok(zzzSource.includes('background-clip:padding-box!important'), 'history card must keep the rounded-corner clip mode');
assert.ok(!/"true"\]\{[^}]*overflow:hidden/.test(zzzSource.slice(zzzSource.indexOf('[data-dsh-fairy-history-surface="true"]{'), zzzSource.indexOf('[data-dsh-fairy-history-surface="true"]{') + 900)), 'history card must not clip its own scroll container');
assert.ok(zzzSource.includes('overflow-y:auto!important'), 'history list must stay scrollable');
assert.ok(/\[data-dsh-fairy-history-surface="true"\]::after\{[\s\S]{0,80}content:none!important/.test(zzzSource), 'host inner ring must be removed from the history frame');
assert.ok(zzzSource.includes('dshDesktopSidebarSurface'), 'shell sidebar plate must be retinted, not left on the host #1c1c1c page colour');
// Sheen stays (it is what makes the card read as paper). The inset shadow was removed
// deliberately: its dark ring drew a second edge inside the 22px curve.
assert.ok(zzzSource.includes('--dsh-zzz-sheen),var(--dsh-zzz-weave)!important'), 'history sheen must stay');
assert.ok(!zzzSource.includes('border-bottom:1px solid #444444!important'), 'session header must not close with a hard rule');
// The host header rule lives on ._727C8a_header, which is NOT inside
// [data-slot="conversation"]; the override must stay un-namespaced or it never matches.
assert.ok(zzzSource.includes('[class*="_727C8a_header"]') && zzzSource.includes('[class*="_727C8a_headerBlank"]'), 'host session-header border must be cleared on the real element');
// The header must not be a painted slab: any fill there re-creates the two hard
// steps (title strip 19.0 above, message field 22.8 below) that read as a seam.
assert.ok(!zzzSource.includes('linear-gradient(180deg,rgba(28,28,28,.96)'), 'session header must not paint its own fill slab');
// The opaque Windows caption row covered rows 0..58 with flat #131313 (texture
// variance 0.00) while the paper below is textured - that edge was the seam.
assert.ok(zzzSource.includes('dshDesktopWindowsCaptionRow'), 'Windows caption row must be cleared so the paper reaches the window top');
// Only body paints above CSS y=32 (paper + halftone, no watermark); below it the
// conversation surface adds the watermark's translucent ink, ~2.6 darker per halftone
// period - that step is the fine horizontal line. The caption carries a matching
// translucent plate so both sides resolve to one tone (measured step 0.16).
const captionStart = zzzSource.indexOf('dshDesktopWindowsCaptionRow"]{');
assert.ok(captionStart >= 0, 'caption row rule must exist');
const captionBlock = zzzSource.slice(captionStart, captionStart + 900);
assert.ok(captionBlock.includes('background-color:rgba(0,0,0,.125)'), 'caption strip must match the watermark ink level at the boundary');
// The 32px strip above the conversation surface showed no halftone because
// .dshDesktopFrame painted a flat rgb(19,19,19) over the textured body.
assert.ok(zzzSource.includes('[class*="dshDesktopFrame"]'), 'shell frame must not paint over the halftone above the conversation surface');

// Every shipped runtime file is checked for developer-machine paths and credentials —
// including the ones added later (guard.js, speak.js, tts-service.js), which the old list
// omitted. That omission is why `F:\FairyVoice\...` shipped in five places while this test
// stayed green.
const shipped = [
  'package.json', 'cordis.patch.yml', 'lib/index.js', 'lib/client.js',
  'lib/diagnostics.js', 'host/balance.js', 'host/model-balance.js',
  'host/voice-pack.js', 'host/speak.js', 'host/tts-service.js', 'host/guard.js',
  'README.md', 'CHANGELOG.md', 'NOTICE', 'FONT-LICENSES.md',
  'locale/en.json', 'locale/zh.json',
];
// Any drive-letter path to a known developer directory, a user-profile path, or the
// local account name. Prose in a comment may legitimately *describe* the path that used
// to ship (the fix is worth documenting); what must never appear is an executable path.
// So comments and the changelog are stripped before matching, and the docs are checked
// only for a real drive-letter path outside backticks.
//
// The extra terms come from the environment so this repository does not have to spell out
// one particular machine's names: set FAIRY_PRIVATE_MARKERS to a comma-separated list when
// you want the gate to also catch your own directory or account name.
const LOCAL_MARKERS = (process.env.FAIRY_PRIVATE_MARKERS || '')
  .split(',')
  .map((marker) => marker.trim())
  .filter(Boolean)
  .map((marker) => marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const PRIVATE_PATH = new RegExp(
  String.raw`[A-Za-z]:[\\/](?:FairyVoice|runningfile|deepseek\b)|C:[\\/]Users[\\/](?!<)`
  + (LOCAL_MARKERS.length ? `|${LOCAL_MARKERS.join('|')}` : ''),
);

/** Remove line comments, block comments, and Markdown fenced blocks. */
function stripProse(text, file) {
  if (file.endsWith('.md')) {
    return text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  }
  if (file.endsWith('.yml')) return text.replace(/^\s*#.*$/gm, '');
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

for (const file of shipped) {
  const source = readFileSync(join(pkg, file), 'utf8');
  assert.doesNotMatch(stripProse(source, file), PRIVATE_PATH, `${file} contains a developer-machine path`);
  assert.doesNotMatch(source, /sk-[A-Za-z0-9]{16,}/, `${file} appears to contain a credential`);
}
// A default that names a real absolute path is the same leak as a literal one: on a
// stranger's machine it points at a file they do not have.
for (const file of shipped.filter((name) => name.endsWith('.js') || name.endsWith('.yml'))) {
  const source = readFileSync(join(pkg, file), 'utf8');
  assert.doesNotMatch(
    source,
    /(?:python|script|logDir|refAudio|voicePackPath|voiceAiPath)\s*:\s*['"][A-Za-z]:/,
    `${file} configures an absolute path as a default`,
  );
}
for (const file of ['lib/index.js', 'lib/diagnostics.js', 'host/balance.js', 'host/model-balance.js', 'host/voice-pack.js', 'host/speak.js', 'host/tts-service.js', 'host/guard.js']) {
  execFileSync(process.execPath, ['--check', join(pkg, file)], { stdio: 'ignore' });
}
const clientSource = readFileSync(join(pkg, 'lib/client.js'), 'utf8');
assert.ok(!clientSource.includes('\r\n'), 'generated client must use normalized LF line endings');
new Function(clientSource);

// The LF assertion above only holds if git does not undo it on checkout.
// `core.autocrlf=true` is the Windows default, so without .gitattributes a fresh clone
// would fail this very test with CRLF and look like a code defect.
const attributesPath = join(suite, '.gitattributes');
assert.ok(existsSync(attributesPath), 'the suite must ship .gitattributes so LF survives a Windows checkout');
const attributes = readFileSync(attributesPath, 'utf8');
for (const artifact of [
  'packages/dsh-fairy/lib/client.js',
  'packages/dsh-fairy-visual/lib/client.js',
  'packages/dsh-balance-meter/lib/client.js',
  'packages/dsh-model-balance/lib/client.js',
]) {
  assert.ok(
    new RegExp(`${artifact.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+text\\s+eol=lf`).test(attributes),
    `${artifact} must be pinned to LF in .gitattributes`,
  );
}

const patch = readFileSync(join(pkg, 'cordis.patch.yml'), 'utf8');
for (const setting of ['enabled: true', 'theme: dark', 'mascotVisible: false', 'powerMode: normal', 'composerDockHeight: 132']) {
  assert.ok(patch.includes(setting), `public default missing: ${setting}`);
}
// Optional integrations must default OFF: installing a theme must not spawn a process.
for (const setting of ['voicePackEnabled: false', 'voiceAiEnabled: false', 'speakEnabled: false']) {
  assert.ok(patch.includes(setting), `optional integration must default off: ${setting}`);
}
// Every field the schema declares must also appear in the shipped patch, otherwise the
// file silently relies on a schema default and drifts from the documented config. This
// is how `ttsAutoStart` and `greetOnEnter` were missing for several releases.
{
  const schemaKeys = [
    ...readFileSync(join(pkg, 'lib/index.js'), 'utf8')
      .slice(readFileSync(join(pkg, 'lib/index.js'), 'utf8').indexOf('export const Config'))
      .matchAll(/^ {2}([A-Za-z][A-Za-z0-9]*):\s*z\./gm),
  ].map((match) => match[1]);
  assert.ok(schemaKeys.length >= 30, `schema key scan found only ${schemaKeys.length} fields`);
  for (const key of schemaKeys) {
    assert.ok(
      new RegExp(`^ {8}${key}:`, 'm').test(patch),
      `cordis.patch.yml is missing schema field: ${key}`,
    );
  }
}
const modelHost = readFileSync(join(pkg, 'host/model-balance.js'), 'utf8');
assert.ok(modelHost.includes("join(DSH_HOME, 'model-balance-snapshot.json')"));
assert.ok(modelHost.includes('FAIRY_BALANCE_MIRROR_FILE'));
// Every loopback route now shares host/guard.js, which owns the 403 verdict.
const guardHost = readFileSync(join(pkg, 'host/guard.js'), 'utf8');
assert.ok(guardHost.includes("'loopback-only'"), 'guard must own the loopback verdict');
for (const file of ['host/balance.js', 'host/model-balance.js', 'host/voice-pack.js', 'host/speak.js', 'host/tts-service.js']) {
  assert.ok(readFileSync(join(pkg, file), 'utf8').includes('guard.js'), `${file} must use the shared host guard`);
}

console.log(JSON.stringify({ ok: true, package: manifest.name, version: manifest.version, files: required.length, defaults: 'current-desktop', privatePaths: 0 }, null, 2));
