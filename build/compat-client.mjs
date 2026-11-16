// Build the client half of `dsh-fairy-visual` from the pristine upstream bundle.
//
// Why this script exists
// ----------------------
// The Fairy client bundle is a prebuilt artifact (upstream builds it with
// tsdown from fairy-visual/src, but this machine has no node_modules for that
// build, so rebuilding from source is not available offline). Upstream targets
// DSH 0.1.x. The 0.2.x runtime removed `ctx.settingsScope`, so the deployed
// bundle has to be adapted.
//
// `Fairy-Deploy/patch-client3.js` did that with *dead* adaptations: it wrote
// `ctx.remote.settings` straight into the artifact, so the next runtime change
// needed a new patch script and a hand-edited anchor. This script instead
// injects a **runtime-adaptive compatibility layer**:
//
//   * settings      -> try ctx.settingsScope.bind -> ctx.remote.settings
//                      (envelope aware) -> inert in-memory scope
//   * current session -> try sessions.list.current -> DOM derivation
//                      (`[data-conversation-session]`, active phase first)
//   * apply()       -> wrapped; a failure logs and disables the Fairy UI for
//                      this page load instead of failing the renderer boot
//                      (a renderer boot failure puts DSH into safe mode)
//
// So a DSH update only breaks the layer if an API it probes is *renamed*;
// even then the page still boots and `data-dsh-fairy-*` attributes + the
// `DSH_FAIRY_LOG` console lines say which probe failed.
//
// Usage:  node build/compat-client.mjs [--check]
// Output: packages/dsh-fairy-visual/lib/client.js

import { readFileSync, writeFileSync, existsSync, copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const suite = join(here, '..');
const PRISTINE = join(suite, '..', 'backup', '20261019-port', 'fairy-visual-client.js');
const TARGET = join(suite, 'packages', 'dsh-fairy-visual', 'lib', 'client.js');
const STASH = join(suite, '..', 'backup', '20261026-pristine-client.js');

export const COMPAT_VERSION = 4;

const COMPAT = String.raw`
		// 鈹€鈹€ dsh-fairy runtime-adaptive compatibility layer (compat v${COMPAT_VERSION}) 鈹€鈹€
		// Every probe below degrades instead of throwing: see build/compat-client.mjs.
		const FAIRY_COMPAT_VERSION = ${COMPAT_VERSION};

		function fairyLog(level, message, error) {
			try {
				const detail = error && (error.code || error.message || String(error));
				const line = 'DSH_FAIRY_LOG ' + JSON.stringify({ compat: FAIRY_COMPAT_VERSION, level, message: String(message), detail: detail || undefined });
				const sink = (level === 'error' && console.error) || (level === 'warn' && console.warn) || console.log;
				sink.call(console, line);
				if (typeof document !== 'undefined' && document.documentElement) {
					document.documentElement.setAttribute('data-dsh-fairy-' + level, String(message).slice(0, 180));
				}
			} catch (ignored) { void ignored; }
		}

		function fairyInertSettings(namespace) {
			const state = { value: {}, revision: undefined };
			const listeners = new Set();
			return {
				namespace,
				compat: 'inert',
				getSnapshot: () => state,
				subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
				set: () => Promise.resolve(false),
			};
		}

		function fairyRemoteSettingsScope(ctx, namespace) {
			const state = { value: {}, revision: undefined };
			const listeners = new Set();
			let disposed = false;
			const emit = () => { for (const listener of Array.from(listeners)) { try { listener(); } catch (error) { void error; } } };
			// 0.2.x wraps every ctx.remote.* result in { ok, value } / { ok:false, error };
			// tolerate a plain value too, in case a later runtime drops the envelope.
			const unwrap = (response) => (response && typeof response === 'object' && 'ok' in response ? (response.ok === true ? response.value : undefined) : response);
			const accept = (view) => {
				if (!view || typeof view !== 'object') return;
				if (view.value !== undefined) state.value = view.value;
				if (view.revision !== undefined) state.revision = view.revision;
			};
			const refresh = () => Promise.resolve(ctx.remote.settings.describe()).then((response) => {
				if (disposed) return;
				const view = unwrap(response);
				const list = view && Array.isArray(view.namespaces) ? view.namespaces : [];
				accept(list.find((entry) => entry && entry.ns === namespace));
				emit();
			}).catch((error) => { fairyLog('warn', 'settings describe failed for ' + namespace, error); });
			void refresh();
			const offs = [];
			try {
				if (typeof ctx.remote.$on === 'function') offs.push(ctx.remote.$on('settings/document-updated', () => { void refresh(); }));
			} catch (error) { void error; }
			try {
				if (typeof ctx.on === 'function') offs.push(ctx.on('connection/reset', () => { void refresh(); }));
			} catch (error) { void error; }
			ctx.effect(() => () => {
				disposed = true;
				for (const off of offs) { try { if (typeof off === 'function') off(); } catch (error) { void error; } }
			}, 'dsh-fairy-settings-scope ' + namespace);
			return {
				namespace,
				compat: 'remote',
				getSnapshot: () => state,
				subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
				set: (field, value) => Promise.resolve(ctx.remote.settings.update(namespace, { [field]: value }, state.revision)).then((response) => {
					const view = unwrap(response);
					if (view === undefined) { void refresh(); return false; }
					accept(view);
					emit();
					return true;
				}).catch((error) => { fairyLog('warn', 'settings update failed for ' + namespace, error); void refresh(); return false; }),
			};
		}

		function createFairySettingsScope(ctx, namespace) {
			try {
				if (ctx && ctx.settingsScope && typeof ctx.settingsScope.bind === 'function') {
					const scope = ctx.settingsScope.bind({ namespace });
					if (scope) return scope; // 0.1.x runtime, kept verbatim
				}
			} catch (error) { fairyLog('warn', 'settingsScope bind failed for ' + namespace, error); }
			try {
				if (ctx && ctx.remote && ctx.remote.settings && typeof ctx.remote.settings.describe === 'function') {
					return fairyRemoteSettingsScope(ctx, namespace);
				}
			} catch (error) { fairyLog('warn', 'remote settings unavailable for ' + namespace, error); }
			fairyLog('warn', 'no settings service for ' + namespace + '; feature degrades to defaults');
			return fairyInertSettings(namespace);
		}

		function installFairyHddCssOverrides() {
			try {
				let el = document.getElementById('dsh-fairy-hdd-overrides');
				if (el === null) {
					el = document.createElement('style');
					el.id = 'dsh-fairy-hdd-overrides';
					el.setAttribute('data-plugin', 'dsh-fairy-visual');
				}
				const S = 'html[data-dsh-fairy-visual] [data-dsh-fairy-sidebar-content="true"]:not([data-dsh-fairy-sidebar-collapsed-content="true"]) [data-slot="sidebar.footer.action"] [aria-label^="DeepSeek 浣欓"]';
				const VALUES = [1, 2, 3, 4].map((n) => S + '>div:nth-child(' + n + ')> :last-child').join(',');
				el.textContent = [
					// 4-column table: label | value | label | value; every value is
					// left-aligned inside its own column (never flush right).
					S + '{display:grid!important;grid-template-columns:max-content max-content max-content max-content!important;grid-template-rows:auto auto!important;column-gap:4px!important;row-gap:3px!important;align-items:baseline!important;justify-content:space-between!important;padding:7px 12px!important;height:auto!important;min-height:56px!important;box-sizing:border-box!important}',
					S + '>div:nth-child(n){display:contents!important}',
					S + '>div>span{white-space:nowrap!important;margin:0!important;line-height:16px!important;align-self:baseline!important;justify-self:start!important}',
					S + '>div>span:first-child{font-size:11px!important;letter-spacing:.02em!important;color:var(--dsw-alias-label-secondary, rgba(180,180,180,.85))!important}',
					VALUES + '{justify-self:start!important;text-align:left!important;margin-left:0!important;font-size:12px!important;font-weight:600!important;font-variant-numeric:tabular-nums!important}',
					// Open-target split button: keep icon and chevron vertically centred.
					'html[data-dsh-fairy-visual] .q3S7JG_split{height:24px!important;align-items:center!important}',
					'html[data-dsh-fairy-visual] .q3S7JG_main,html[data-dsh-fairy-visual] .q3S7JG_chevron{align-items:center!important;justify-content:center!important;align-self:center!important;height:100%!important;padding-top:0!important;padding-bottom:0!important;line-height:1!important}',
					'html[data-dsh-fairy-visual] .q3S7JG_main img{display:block!important;margin:0!important;align-self:center!important;object-fit:contain!important;vertical-align:middle!important}',
					'html[data-dsh-fairy-visual] .q3S7JG_main>span{display:inline-flex!important;align-items:center!important;line-height:1!important}',
					'html[data-dsh-fairy-visual] .q3S7JG_main svg{display:block!important;align-self:center!important}',
				].join('\n');
				(document.head || document.documentElement).appendChild(el);
			} catch (error) { void error; }
		}

		// Low-power mode should not freeze the eye dead: it drops every expensive
		// layer (halo, glows, filters, eye breathing) but keeps ONE cheap ripple
		// ring so the mascot still reads as alive. Transform + opacity only.
		function installFairyVisualOverrides() {
			try {
				let el = document.getElementById('dsh-fairy-visual-overrides');
				if (el === null) {
					el = document.createElement('style');
					el.id = 'dsh-fairy-visual-overrides';
					el.setAttribute('data-plugin', 'dsh-fairy-visual');
				}
				const M = '[data-dsh-fairy-mascot-root="true"][data-low-power]';
				el.textContent = [
					M + ' .dsh-fairy-lash-pulse{display:block!important;animation:none!important}',
					M + ' .dsh-fairy-lash-pulse-wave{animation:dsh-fairy-lowpower-ripple 7.2s cubic-bezier(.22,.61,.36,1) infinite!important;transform-box:view-box;transform-origin:80px 80px;will-change:auto!important}',
					M + ' .dsh-fairy-lash-pulse-wave circle:nth-child(-n+3){display:none!important}',
					M + ' .dsh-fairy-lash-pulse-wave circle{stroke-opacity:.22!important}',
					'@keyframes dsh-fairy-lowpower-ripple{0%{transform:scale(.84);opacity:0}14%{opacity:.62}70%{opacity:.16}100%{transform:scale(1.5);opacity:0}}',
					'@media (prefers-reduced-motion: reduce){' + M + ' .dsh-fairy-lash-pulse-wave{animation:none!important;opacity:.22!important}}',
				].join('\n');
				(document.head || document.documentElement).appendChild(el);
			} catch (error) { void error; }
		}

		// New-session (hero) placeholder: 0.1.x used a <textarea>, 0.2.x renders a
		// Lexical contenteditable plus a [data-composer-placeholder] line, so the
		// hero projection writes the Fairy prompt into whichever one exists.
		const __fairyHeroPlaceholder = { el: null, text: null, editable: null, attr: null };
		function applyFairyHeroPlaceholder(scope, text) {
			try {
				if (!scope || !text) return;
				const el = scope.querySelector('[data-composer-placeholder]');
				if (el && __fairyHeroPlaceholder.el !== el) {
					__fairyHeroPlaceholder.el = el;
					__fairyHeroPlaceholder.text = el.textContent;
				}
				if (el && el.textContent !== text) el.textContent = text;
				const editable = scope.querySelector('[contenteditable="true"]');
				if (editable && __fairyHeroPlaceholder.editable !== editable) {
					__fairyHeroPlaceholder.editable = editable;
					__fairyHeroPlaceholder.attr = editable.getAttribute('data-placeholder');
				}
				if (editable && editable.getAttribute('data-placeholder') !== text) editable.setAttribute('data-placeholder', text);
			} catch (error) { void error; }
		}
		function restoreFairyHeroPlaceholder() {
			try {
				if (__fairyHeroPlaceholder.el && __fairyHeroPlaceholder.text != null) __fairyHeroPlaceholder.el.textContent = __fairyHeroPlaceholder.text;
				if (__fairyHeroPlaceholder.editable && __fairyHeroPlaceholder.attr != null) __fairyHeroPlaceholder.editable.setAttribute('data-placeholder', __fairyHeroPlaceholder.attr);
			} catch (error) { void error; }
			__fairyHeroPlaceholder.el = null;
			__fairyHeroPlaceholder.text = null;
			__fairyHeroPlaceholder.editable = null;
			__fairyHeroPlaceholder.attr = null;
		}

		function fairyCurrentSessionId(sessions) {
			// 1) 0.1.x session list exposed the active id directly.
			try {
				const legacy = sessions && sessions.list && typeof sessions.list.getSnapshot === 'function'
					? sessions.list.getSnapshot().current
					: undefined;
				if (legacy != null) return legacy;
			} catch (error) { void error; }
			// 2) 0.2.x: derive it from the conversation DOM (no such service exists).
			try {
				if (typeof document === 'undefined') return undefined;
				const occurrences = Array.from(document.querySelectorAll('[data-conversation-region="chat"][data-conversation-session]'));
				const readable = occurrences.filter((el) => {
					const rect = el.getBoundingClientRect();
					return rect.width > 0 && rect.height > 0;
				});
				const pool = readable.length ? readable : occurrences;
				for (const el of pool) {
					const phase = el.closest('[data-phase]');
					if (phase && phase.getAttribute('data-phase') === 'active') return el.getAttribute('data-conversation-session') || undefined;
				}
				if (pool.length) return pool[pool.length - 1].getAttribute('data-conversation-session') || undefined;
			} catch (error) { void error; }
			return undefined;
		}

		function watchFairySessionBinding(controller) {
			try {
				let scheduled = false;
				const schedule = () => {
					if (scheduled) return;
					scheduled = true;
					const run = () => { scheduled = false; try { controller.bind(); } catch (error) { fairyLog('warn', 'session rebind failed', error); } };
					if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run); else setTimeout(run, 16);
				};
				const observer = new MutationObserver(schedule);
				observer.observe(document.body, {
					subtree: true,
					attributes: true,
					attributeFilter: ['data-conversation-session', 'data-phase', 'data-content-phase'],
				});
				return () => observer.disconnect();
			} catch (error) {
				fairyLog('warn', 'session rebind observer unavailable', error);
				return () => {};
			}
		}

		// A renderer boot failure is what puts DSH into safe mode, so apply() must
		// never throw. diagnostics.guard() rethrows by design; this wrapper is last.
		function __fairyGuardedApply(ctx) {
			try {
				return apply(ctx);
			} catch (error) {
				fairyLog('error', 'apply() failed; Fairy UI disabled for this page load', error);
				return undefined;
			}
		}

		`;

function fail(message) {
  throw new Error(`compat-client: ${message}`);
}

function transform(source) {
  let c = source;
  const before = c.length;

  // 1) The two settings namespaces: dead `ctx.settingsScope.bind(...)` call sites
  //    become the adaptive factory.
  let bindings = 0;
  c = c.replace(/ctx\.settingsScope\.bind\(\{\s*namespace:\s*SETTINGS_NAMESPACE\s*\}\)/g, () => {
    bindings += 1;
    return 'createFairySettingsScope(ctx, SETTINGS_NAMESPACE)';
  });
  c = c.replace(/ctx\.settingsScope\.bind\(\{\s*namespace:\s*IDENTITY_SETTINGS_NAMESPACE\s*\}\)/g, () => {
    bindings += 1;
    return 'createFairySettingsScope(ctx, IDENTITY_SETTINGS_NAMESPACE)';
  });
  if (bindings !== 2) fail(`expected 2 settingsScope bindings, replaced ${bindings}`);

  // 2) Install the compatibility layer just before apply().
  if (!/function apply\(ctx\) \{/.test(c)) fail('apply() not found');
  c = c.replace(/function apply\(ctx\) \{/, () => `${COMPAT}function apply(ctx) {`);

  // 3) Host CSS overrides (balance card grid, open-target icon centring) run
  //    alongside the bundle's own stylesheet injection.
  const styleCall = /(\n\t+injectStyles\(\);)/;
  if (!styleCall.test(c)) fail('injectStyles() call site not found');
  c = c.replace(styleCall, (match) => `${match}\n\t\t\t\ttry { installFairyHddCssOverrides(); } catch (overrideError) { void overrideError; }\n\t\t\t\ttry { installFairyVisualOverrides(); } catch (overrideError2) { void overrideError2; }`);

  // 4) Declare every service the adaptive path touches. "remote" is the service,
  //    "remote.settings" the namespace on it: BOTH are required by 0.2.x.
  const injectRe = /inject:\s*\[\s*"slots",\s*"sessions",\s*"settingsScope"\s*\]/;
  if (!injectRe.test(c)) fail('inject list not found');
  c = c.replace(injectRe, 'inject: ["slots", "sessions", "remote", "remote.settings"]');

  // 5) Active-session binding for 0.2.x + rebind when the conversation changes.
  const bindRe = /const id = this\.sessions\.list\.getSnapshot\(\)\.current;/;
  if (!bindRe.test(c)) fail('session bind anchor not found');
  c = c.replace(bindRe, 'const id = fairyCurrentSessionId(this.sessions);');
  const disposeAnchor = 'ctx.effect(() => () => controller.dispose(), "dsh-fairy-visual controller");';
  if (!c.includes(disposeAnchor)) fail('controller dispose anchor not found');
  c = c.replace(disposeAnchor, `${disposeAnchor}\n\t\t\t\tctx.effect(() => watchFairySessionBinding(controller), "dsh-fairy-visual session rebind");`);

  // 6) HDD mode/session glitch transition: 420ms read as too fast (720ms chosen).
  let durations = 0;
  c = c.replace(/const duration = 420;/g, () => {
    durations += 1;
    return 'const duration = 720;';
  });
  if (durations !== 2) fail(`expected 2 transition durations, replaced ${durations}`);

  // 7) New-session hero on 0.2.x: the composer no longer has a <textarea>, so the
  //    projection used to bail out (native "鎺㈢储鏈嚦涔嬪" stayed visible and the
  //    Fairy hero + its 鐪佺數妯″紡 toggle never mounted). Keep the headline as the
  //    only requirement and write the Fairy prompt through the Lexical
  //    placeholder node ([data-composer-placeholder] / contenteditable) instead.
  const heroBail = 'if (!nextHeadline || !nextTextarea) return clearHero();';
  if ((c.match(/if \(!nextHeadline \|\| !nextTextarea\) return clearHero\(\);/g) || []).length !== 1) {
    fail('hero bail anchor not found');
  }
  c = c.replace(heroBail, 'if (!nextHeadline) return clearHero();');

  const heroGate = /if \(hddEnabled\) \{(\s*\n\s*)if \(textarea !== nextTextarea\)/;
  if (!heroGate.test(c)) fail('hero placeholder gate not found');
  c = c.replace(heroGate, (match, ws) => `if (hddEnabled && nextTextarea) {${ws}if (textarea !== nextTextarea)`);

  if ((c.match(/\} else restoreTextarea\(\);/g) || []).length !== 1) fail('hero placeholder else anchor not found');
  c = c.replace('} else restoreTextarea();', [
    '} else {',
    '\t\t\t\t\t\t\trestoreTextarea();',
    '\t\t\t\t\t\t\tif (hddEnabled && card) applyFairyHeroPlaceholder(card, replacementPlaceholder);',
    '\t\t\t\t\t\t\telse restoreFairyHeroPlaceholder();',
    '\t\t\t\t\t\t}',
  ].join('\n'));

  const heroClear = /nativeHeadline = null;(\s*\n\s*)restoreTextarea\(\);/;
  if (!heroClear.test(c)) fail('hero clear anchor not found');
  c = c.replace(heroClear, (match, ws) => `nativeHeadline = null;${ws}restoreTextarea();${ws}restoreFairyHeroPlaceholder();`);

  // A missing composer card must not break hero geometry (older shells lack it).
  c = c.replace('const composerRect = card.getBoundingClientRect();', 'const composerRect = (card || hero).getBoundingClientRect();');
  c = c.replace(/(\s*)resizeObserver\.observe\(card\);/, (match, ws) => `${ws}if (card) resizeObserver.observe(card);`);

  // 8) DSH 2.0 anchors the center column as `main.conversation`; the old
  //    `[data-slot="conversation"]` anchor no longer exists. Re-point ONLY the
  //    new-session hero and its toggle host (read-only projections). The HDD
  //    composer dock keeps resolving the old anchor on purpose: it is the part
  //    that broke typing on newer runtimes, so it must stay inert.
  const heroConversation = 'const hero = phase(conversation(document), "hero");';
  if (!c.includes(heroConversation)) fail('hero conversation anchor not found');
  c = c.replace(heroConversation, 'const hero = phase(conversation(document) || document.querySelector(\'[data-slot="main.conversation"]\'), "hero");');
  if ((c.match(/const conversationSurface = conversation\(document\);/g) || []).length !== 2) fail('conversationSurface anchors not found');
  c = c.replace(/const conversationSurface = conversation\(document\);/g, 'const conversationSurface = conversation(document) || document.querySelector(\'[data-slot="main.conversation"]\');');

  // 9) Last-resort guard: a throwing apply() must not fail the renderer boot.
  const exportRe = /module\.exports = \{\s*\n\t+apply,/;
  if (!exportRe.test(c)) fail('module.exports apply anchor not found');
  c = c.replace(exportRe, 'module.exports = {\n\t\t\tapply: __fairyGuardedApply,');

  // 10) Assert the artifact carries what we think it carries.
  const assertions = [
    ['settingsScope namespaced call sites gone', !/ctx\.settingsScope\.bind\(\{\s*namespace:\s*(SETTINGS|IDENTITY_SETTINGS)_NAMESPACE/.test(c)],
    ['settingsScope probe kept inside adaptor', (c.match(/ctx\.settingsScope\.bind\(/g) || []).length === 1],
    ['adaptive factory defined once', (c.match(/function createFairySettingsScope/g) || []).length === 1],
    ['adaptive factory used twice', (c.match(/createFairySettingsScope\(ctx,/g) || []).length === 3],
    ['remote inject declared', c.includes('inject: ["slots", "sessions", "remote", "remote.settings"]')],
    ['envelope unwrap present', c.includes("'ok' in response")],
    ['session DOM fallback present', c.includes('fairyCurrentSessionId(this.sessions)')],
    ['rebind observer installed', c.includes('watchFairySessionBinding(controller)')],
    ['guarded apply exported', c.includes('apply: __fairyGuardedApply')],
    ['compat version marker', c.includes(`const FAIRY_COMPAT_VERSION = ${COMPAT_VERSION};`)],
    ['inert settings fallback', c.includes('feature degrades to defaults')],
    ['hero projection free of textarea requirement', c.includes('if (!nextHeadline) return clearHero();')],
    ['hero placeholder DOM bridge', c.includes('applyFairyHeroPlaceholder(card, replacementPlaceholder)')],
    ['low-power ripple styles installed', c.includes('installFairyVisualOverrides()')],
    ['hero reads the main.conversation anchor', c.includes('[data-slot="main.conversation"]')],
  ];
  for (const [label, ok] of assertions) if (!ok) fail(`assertion failed: ${label}`);

  return { code: c, before, bindings, durations };
}

const checkOnly = process.argv.includes('--check');

if (!existsSync(PRISTINE)) fail(`pristine bundle missing: ${PRISTINE}`);
if (!checkOnly) {
  mkdirSync(dirname(TARGET), { recursive: true });
  // Keep a copy of the untouched upstream artifact next to the build output so a
  // later session can diff "upstream" against "shipped".
  mkdirSync(dirname(STASH), { recursive: true });
  if (!existsSync(STASH)) copyFileSync(PRISTINE, STASH);
}

const { code, before, bindings, durations } = transform(readFileSync(PRISTINE, 'utf8'));
// Syntax gate before anything is written: the artifact is plain script text.
// eslint-disable-next-line no-new-func
new Function(code);

if (checkOnly) {
  console.log(JSON.stringify({ ok: true, check: 'passed', compatVersion: COMPAT_VERSION, bytesAfter: code.length }, null, 2));
} else {
  writeFileSync(TARGET, code, 'utf8');
  console.log(JSON.stringify({
    ok: true,
    pristine: PRISTINE,
    target: TARGET,
    compatVersion: COMPAT_VERSION,
    bytesBefore: before,
    bytesAfter: code.length,
    bindings,
    durations,
  }, null, 2));
}
