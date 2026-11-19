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

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const suite = join(here, '..');
// Pristine inputs are vendored inside this repository. A clean clone can rebuild
// without the original Fairy-Deploy backup/staging directories or any local path.
const PRISTINE = join(suite, 'vendor', 'fairy-visual-client.js');
const TARGET = join(suite, 'packages', 'dsh-fairy-visual', 'lib', 'client.js');

export const COMPAT_VERSION = 5;

const COMPAT = String.raw`
		// ── dsh-fairy runtime-adaptive compatibility layer (compat v${COMPAT_VERSION}) ──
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
				const S = 'html[data-dsh-fairy-visual] [data-dsh-fairy-sidebar-content="true"]:not([data-dsh-fairy-sidebar-collapsed-content="true"]) [data-slot="sidebar.footer.action"] [aria-label^="DeepSeek 余额"]';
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

		// New-session hero mark. The native hero renders a whale through the public
		// slot 'conversation.hero.brand.mark'; filling that slot with the Fairy eye +
		// name + subtitle replaces the whale. The eye reuses the mascot's own SVG
		// asset, so the hero shows the same drawing as the big Fairy eye.
		function HeroFairyBrand() {
			let markSvg = '';
			try { markSvg = require_mascot_eye_svg(); } catch (error) { void error; }
			// The mascot asset carries a full-size white 'eye-flicker' disc that the
			// mascot's own scoped stylesheet keeps transparent while it animates the
			// ripple. That stylesheet is not in effect for the hero mark, so the raw
			// markup would paint a white coin. Drop the layer from the markup itself
			// instead of depending on CSS.
			if (markSvg) markSvg = markSvg.replace(/<circle class="dsh-fairy-eye-flicker"[\s\S]*?\/>/, '');
			return jsxs("span", {
				className: "dsh-fairy-hero-brand",
				children: [
					jsx("span", {
						className: "dsh-fairy-hero-brand-icon",
						children: [
							// Ripple: the mascot paints it as its own overlay <svg>, because a
							// CSS border/box-shadow ring is only round while border-radius
							// survives the host stylesheet. SVG circles are round by geometry.
							jsx("svg", {
								className: "dsh-fairy-hero-brand-ripple",
								viewBox: "0 0 160 160",
								"aria-hidden": "true",
								children: jsx("g", {
									className: "dsh-fairy-hero-brand-ripple-wave",
									fill: "none",
									stroke: "#f4fdff",
									children: [
										jsx("circle", { cx: 80, cy: 80, r: 78, strokeWidth: 11, strokeOpacity: 0.05 }),
										jsx("circle", { cx: 80, cy: 80, r: 78, strokeWidth: 7, strokeOpacity: 0.07 }),
										jsx("circle", { cx: 80, cy: 80, r: 78, strokeWidth: 3.6, strokeOpacity: 0.11 }),
										jsx("circle", { cx: 80, cy: 80, r: 78, strokeWidth: 1.6, strokeOpacity: 0.2 })
									]
								})
							}),
							markSvg
								? jsx("span", { dangerouslySetInnerHTML: { __html: markSvg } })
								: jsx(FairyMarkEye, {})
						]
					}),
					jsxs("span", {
						className: "dsh-fairy-hero-brand-copy",
						children: [
							jsx("span", { className: "dsh-fairy-hero-brand-title", children: "Fairy" }),
							jsx("span", { className: "dsh-fairy-hero-brand-sub", children: "Ⅲ型总序式集成泛用人工智能" })
						]
					})
				]
			});
		}

		// Hero brand layout: the native headline group (invisible, but it still took
		// layout space) is dropped so the mark itself is what gets centred.
		function installFairyHeroBrandStyles() {
			try {
				let el = document.getElementById('dsh-fairy-hero-brand-style');
				if (el === null) {
					el = document.createElement('style');
					el.id = 'dsh-fairy-hero-brand-style';
					el.setAttribute('data-plugin', 'dsh-fairy-visual');
				}
				const HERO = 'html[data-dsh-fairy-visual] [data-phase="hero"]';
				el.textContent = [
					HERO + ' [class*="titleGroup"]{display:none!important}',
					HERO + ' span:has(> [data-slot="conversation.hero.brand.mark"]) + span{display:none!important}',
					'.dsh-fairy-hero-brand{display:inline-flex;align-items:center;gap:40px;justify-content:center;user-select:none}',
					'.dsh-fairy-hero-brand-icon{position:relative;display:flex;align-items:center;justify-content:center;width:144px;height:144px;flex:none;isolation:isolate;transform:translateX(-30px)}',
					'.dsh-fairy-hero-brand-icon:before{content:"";position:absolute;inset:-16%;border-radius:50%;corner-shape:round;background:radial-gradient(circle,rgba(96,190,255,.20),rgba(96,190,255,.06) 50%,transparent 72%);z-index:-1}',
					'.dsh-fairy-hero-brand-icon svg{display:block;width:144px;height:144px;overflow:visible}',
					'.dsh-fairy-hero-brand-icon .dsh-fairy-eye-flicker{display:none!important}',
					'.dsh-fairy-hero-brand-icon .dsh-fairy-glitch-blocks{display:none!important}',
					'.dsh-fairy-hero-brand-icon .dsh-fairy-eye{transform:scale(.9,.9);transform-origin:80px 80px;transform-box:view-box;animation:dsh-fairy-hero-blink 6s cubic-bezier(.4,0,.6,1) infinite}',
					'@keyframes dsh-fairy-hero-blink{0%,89.4%,100%{transform:scale(.9,.9)}90.6%{transform:scale(.9,.07)}91.8%{transform:scale(.9,.07)}93%{transform:scale(.9,.9)}}',
					'.dsh-fairy-hero-brand-icon .dsh-fairy-mark-eye{transform:scale(3.79)!important;transform-origin:center!important;flex:none}',
					// Idle motion: the mascot's own animation rules only match inside
					// [data-dsh-fairy-mascot-root="true"], so the hero restates the same
					// breathing / lash idle timelines under its own keyframe names. No
					// JS motion clock is involved, and prefers-reduced-motion turns it off.
					'.dsh-fairy-hero-brand-icon .dsh-fairy-sclera{animation:dsh-fairy-hero-breathe-outer 1.2s cubic-bezier(.72,0,.28,1) 0s infinite alternate;transform-box:view-box;transform-origin:80px 80px;will-change:transform}',
					'.dsh-fairy-hero-brand-icon .dsh-fairy-layer-three{animation:dsh-fairy-hero-breathe-three 1.2s cubic-bezier(.72,0,.28,1) -.075s infinite alternate;transform-box:view-box;transform-origin:80px 80px;will-change:transform}',
					'.dsh-fairy-hero-brand-icon .dsh-fairy-layer-two{animation:dsh-fairy-hero-breathe-two 1.2s cubic-bezier(.72,0,.28,1) -.15s infinite alternate;transform-box:view-box;transform-origin:80px 80px;will-change:transform}',
					'.dsh-fairy-hero-brand-icon .dsh-fairy-layer-one{animation:dsh-fairy-hero-breathe-inner 1.2s cubic-bezier(.72,0,.28,1) -.3s infinite alternate;transform-box:view-box;transform-origin:80px 80px;will-change:transform}',
					'.dsh-fairy-hero-brand-icon .dsh-fairy-corners{animation:dsh-fairy-hero-lash-spin 30s linear infinite;transform-box:view-box;transform-origin:80px 80px;will-change:transform}',
					'.dsh-fairy-hero-brand-ripple{position:absolute;left:0;top:0;width:144px;height:144px;overflow:visible;pointer-events:none;z-index:-1}',
					'.dsh-fairy-hero-brand-ripple-wave{transform-box:view-box;transform-origin:80px 80px;opacity:0;animation:dsh-fairy-hero-ripple 4s cubic-bezier(.42,0,.22,1) infinite}',
					'@keyframes dsh-fairy-hero-breathe-outer{from{transform:scale(.985)}to{transform:scale(.91)}}',
					'@keyframes dsh-fairy-hero-breathe-three{from{transform:scale(1)}to{transform:scale(.9)}}',
					'@keyframes dsh-fairy-hero-breathe-two{from{transform:scale(1)}to{transform:scale(.87)}}',
					'@keyframes dsh-fairy-hero-breathe-inner{from{transform:scale(1)}to{transform:scale(.85)}}',
					'@keyframes dsh-fairy-hero-lash-spin{to{transform:rotate(360deg)}}',
					'@keyframes dsh-fairy-hero-ripple{0%{opacity:0;transform:scale(1)}6%{opacity:.62}16%{opacity:.3}26%{opacity:0;transform:scale(1.3)}100%{opacity:0;transform:scale(1.34)}}',
					'@media (prefers-reduced-motion:reduce){.dsh-fairy-hero-brand-icon .dsh-fairy-eye,.dsh-fairy-hero-brand-icon .dsh-fairy-sclera,.dsh-fairy-hero-brand-icon .dsh-fairy-layer-three,.dsh-fairy-hero-brand-icon .dsh-fairy-layer-two,.dsh-fairy-hero-brand-icon .dsh-fairy-layer-one,.dsh-fairy-hero-brand-icon .dsh-fairy-corners,.dsh-fairy-hero-brand-ripple-wave{animation:none!important}}',
					'.dsh-fairy-hero-brand-copy{display:flex;flex-direction:column;align-items:flex-start;gap:14px}',
					'.dsh-fairy-hero-brand-title{font-family:"Bahnschrift","Segoe UI Variable Display",system-ui,sans-serif;font-size:44px;font-weight:600;line-height:1;letter-spacing:.14em;color:#eef4fb}',
					'.dsh-fairy-hero-brand-sub{font-family:"Noto Sans SC","Microsoft YaHei",sans-serif;font-size:14px;font-weight:500;line-height:1;letter-spacing:.14em;color:#8ea6bd}',
					// Keep the brand legible when the existing light-theme switch is used.
					// Dark-mode values stay byte-for-byte identical to the approved design.
					'html[data-dsh-fairy-theme="light"] .dsh-fairy-hero-brand-title{color:#172531}',
					'html[data-dsh-fairy-theme="light"] .dsh-fairy-hero-brand-sub{color:#526675}',
					'html[data-dsh-fairy-theme="light"] .dsh-fairy-hero-brand-ripple-wave{stroke:#1688ce}',
					// Low-power keeps the authored blink + 4s ripple, but stops the five
					// continuous breathing/spinning timelines. Normal mode is unchanged.
					'html[data-dsh-fairy-power-mode="low-power"] .dsh-fairy-hero-brand-icon .dsh-fairy-sclera{animation:none!important;transform:scale(.95)}',
					'html[data-dsh-fairy-power-mode="low-power"] .dsh-fairy-hero-brand-icon .dsh-fairy-layer-three{animation:none!important;transform:scale(.95)}',
					'html[data-dsh-fairy-power-mode="low-power"] .dsh-fairy-hero-brand-icon .dsh-fairy-layer-two{animation:none!important;transform:scale(.93)}',
					'html[data-dsh-fairy-power-mode="low-power"] .dsh-fairy-hero-brand-icon .dsh-fairy-layer-one{animation:none!important;transform:scale(.92)}',
					'html[data-dsh-fairy-power-mode="low-power"] .dsh-fairy-hero-brand-icon .dsh-fairy-corners{animation:none!important}',
					'@media (max-width:520px){.dsh-fairy-hero-brand{gap:20px}.dsh-fairy-hero-brand-icon{width:88px;height:88px;transform:translateX(-16px)}.dsh-fairy-hero-brand-icon svg{width:88px;height:88px}.dsh-fairy-hero-brand-ripple{width:88px;height:88px}.dsh-fairy-hero-brand-title{font-size:26px;letter-spacing:.1em}.dsh-fairy-hero-brand-sub{font-size:10px;letter-spacing:.18em}}',
				].join('\n');
				(document.head || document.documentElement).appendChild(el);
			} catch (error) { void error; }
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
				let disposed = false;
				let frame = 0;
				let timer = 0;
				const schedule = () => {
					if (disposed || frame || timer) return;
					const run = () => {
						frame = 0;
						timer = 0;
						if (disposed) return;
						try { controller.bind(); } catch (error) { fairyLog('warn', 'session rebind failed', error); }
					};
					if (typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(run);
					else timer = setTimeout(run, 16);
				};
				const observer = new MutationObserver((records) => {
					// Attribute changes already use the narrow filter below. For child
					// insertion/removal, react only when a conversation surface is involved;
					// unrelated plugins updating their own UI must not rebind Fairy.
					const relevant = records.some((record) => {
						if (record.type === 'attributes') return true;
						const nodes = [record.target, ...record.addedNodes, ...record.removedNodes];
						return nodes.some((node) => node && node.nodeType === 1 && (
							node.matches?.('[data-conversation-region="chat"],[data-phase],[data-content-phase]')
							|| node.querySelector?.('[data-conversation-region="chat"][data-conversation-session]')
						));
					});
					if (relevant) schedule();
				});
				observer.observe(document.body, {
					subtree: true,
					childList: true,
					attributes: true,
					attributeFilter: ['data-conversation-session', 'data-phase', 'data-content-phase'],
				});
				return () => {
					disposed = true;
					observer.disconnect();
					if (frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
					if (timer) clearTimeout(timer);
					frame = 0;
					timer = 0;
				};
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

const MODE_TRACE_HELPER = String.raw`
			function reportFairyModeTrace(stage, detail = {}) {
				try {
					const trace = window.__fairyToggleTrace = Array.isArray(window.__fairyToggleTrace) ? window.__fairyToggleTrace : [];
					trace.push({ stage, at: Math.round(performance.now()), ...detail });
					while (trace.length > 24) trace.shift();
					try { localStorage.setItem('__fairy_toggle', JSON.stringify(trace)); } catch (error) { void error; }
					void fetch('/model-balance', {
						method: 'POST',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify({ units: { __fairy_toggle: JSON.stringify(trace) } }),
						keepalive: true
					}).catch(() => {});
				} catch (error) { void error; }
			}
`;

const IDEMPOTENT_SYNC_DOCUMENT_MODE = String.raw`
	function syncDocumentMode(snapshot) {
		const value = snapshot?.value || snapshot || {};
		if (snapshot?.status === "loading") return;
		const enabled = Boolean(value.enabled);
		const theme = value.theme === "light" ? "light" : "dark";
		const powerMode = value.powerMode === "low-power" ? "low-power" : "normal";
		const root = document.documentElement;
		const set = (name, next) => {
			if (root.getAttribute(name) !== next) root.setAttribute(name, next);
		};
		const clear = (name) => {
			if (root.hasAttribute(name)) root.removeAttribute(name);
		};
		if (enabled) {
			set("data-dsh-fairy-visual", "");
			set(THEME_ATTR, theme);
			set(MODE_ATTR, "hdd");
			set(POWER_MODE_ATTR, powerMode);
		} else {
			clear("data-dsh-fairy-visual");
			clear(THEME_ATTR);
			clear(MODE_ATTR);
			clear(POWER_MODE_ATTR);
		}
	}
`;

const OPTIMISTIC_CONTROLLER_SET = String.raw`
			set(field, value) {
				const normalized = normalizeSetting(field, value, this.state.settings);
				const changed = normalized !== this.state.settings[field];
				const previous = this.lastGoodSettings || this.state.settings;
				if (field === "enabled" && changed) this.modeTransition.trigger();
				const applyLocal = () => {
					const next = migrateVisualSettings({
						...this.state.settings,
						[field]: normalized
					});
					this.state = {
						...this.state,
						settings: next
					};
					syncDocumentMode({ value: next });
					this.emit();
				};
				const persist = () => Promise.resolve(this.settings.set(field, normalized)).then((result) => {
					if (result === false) throw new Error("Fairy settings write was rejected: " + field);
					this.lastGoodSettings = this.state.settings;
					return result;
				});
				const write = () => new Promise((resolve) => {
					const run = () => {
						applyLocal();
						resolve(persist());
					};
					// Let the original glitch capture reach the compositor before the
					// global theme attributes change. Persistence happens afterwards.
					if (field === "enabled" && changed && typeof requestAnimationFrame === "function") requestAnimationFrame(run);
					else if (field === "enabled" && changed) setTimeout(run, 16);
					else run();
				});
				return Promise.resolve().then(() => field === "theme" && changed ? this.themeTransition.run(write) : write()).catch((error) => {
					this.state = {
						...this.state,
						settings: previous
					};
					this.lastGoodSettings = previous;
					syncDocumentMode({ value: previous });
					this.emit();
					throw error;
				});
			}
`;

function fail(message) {
  throw new Error(`compat-client: ${message}`);
}

function transform(source) {
  // git archive / checkout may materialize pristine files as CRLF on Windows.
  // Normalize at the build boundary so anchors and generated bytes are portable.
  let c = source.replace(/\r\n/g, '\n');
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
  const identityScope = 'const identitySettings = createFairySettingsScope(ctx, IDENTITY_SETTINGS_NAMESPACE);';
  if (!c.includes(identityScope)) fail('identity settings scope anchor not found');
  // merge-bundles folds both namespaces into `fairy`; share one remote document
  // and one revision in that layout instead of racing two independent scopes.
  c = c.replace(identityScope, 'const identitySettings = SETTINGS_NAMESPACE === IDENTITY_SETTINGS_NAMESPACE ? settings : createFairySettingsScope(ctx, IDENTITY_SETTINGS_NAMESPACE);');

  // 2) Install the compatibility layer just before apply().
  if (!/function apply\(ctx\) \{/.test(c)) fail('apply() not found');
  c = c.replace(/function apply\(ctx\) \{/, () => `${COMPAT}function apply(ctx) {`);

  // 3) Host CSS overrides (balance card grid, open-target icon centring) run
  //    alongside the bundle's own stylesheet injection.
  const styleCall = /(\n\t+injectStyles\(\);)/;
  if (!styleCall.test(c)) fail('injectStyles() call site not found');
  c = c.replace(styleCall, (match) => `${match}\n\t\t\t\ttry { installFairyHddCssOverrides(); } catch (overrideError) { void overrideError; }\n\t\t\t\ttry { installFairyHeroBrandStyles(); } catch (overrideError2) { void overrideError2; }`);

  // 4) Declare every service the adaptive path touches. "remote" is the service,
  //    "remote.settings" the namespace on it: BOTH are required by 0.2.x.
  const injectRe = /inject:\s*\[\s*"slots",\s*"sessions",\s*"settingsScope"\s*\]/;
  if (!injectRe.test(c)) fail('inject list not found');
  c = c.replace(injectRe, 'inject: ["slots", "sessions", "remote", "remote.settings"]');

  // 4b) Do not wait for the host settings round-trip before repainting the UI.
  // The original mode effect is kept intact; it gets one frame before the local
  // theme switch, while persistence continues in the background. Root attribute
  // writes are idempotent so the remote echo cannot trigger a second reflow.
  const syncModeRe = /\tfunction syncDocumentMode\(snapshot\) \{[\s\S]*?(?=\n\tvar init_utils)/;
  if (!syncModeRe.test(c)) fail('syncDocumentMode anchor not found');
  c = c.replace(syncModeRe, () => IDEMPOTENT_SYNC_DOCUMENT_MODE);
  const controllerSetRe = /\t\t\tset\(field, value\) \{[\s\S]*?(?=\n\t\t\tdispose\(\) \{)/;
  if (!controllerSetRe.test(c)) fail('Controller.set anchor not found');
  c = c.replace(controllerSetRe, () => OPTIMISTIC_CONTROLLER_SET);

  // 5) Active-session binding for 0.2.x + rebind when the conversation changes.
  // Session services are optional in reduced/web profiles: absence must degrade
  // to the DOM resolver instead of preventing the rest of the theme from loading.
  const listSubscribe = 'this.listOff = sessions.list.subscribe(() => this.bind());';
  if (!c.includes(listSubscribe)) fail('session list subscribe anchor not found');
  c = c.replace(listSubscribe, 'this.listOff = sessions?.list?.subscribe?.(() => this.bind()) || null;');
  const sessionBinding = 'const next = id == null ? null : this.sessions.binding(id)?.session || null;';
  if (!c.includes(sessionBinding)) fail('session binding anchor not found');
  c = c.replace(sessionBinding, 'const next = id == null ? null : this.sessions?.binding?.(id)?.session || null;');
  const bindRe = /const id = this\.sessions\.list\.getSnapshot\(\)\.current;/;
  if (!bindRe.test(c)) fail('session bind anchor not found');
  c = c.replace(bindRe, 'const id = fairyCurrentSessionId(this.sessions);');
  const disposeAnchor = 'ctx.effect(() => () => controller.dispose(), "dsh-fairy-visual controller");';
  if (!c.includes(disposeAnchor)) fail('controller dispose anchor not found');
  c = c.replace(disposeAnchor, `${disposeAnchor}\n\t\t\t\tctx.effect(() => watchFairySessionBinding(controller), "dsh-fairy-visual session rebind");`);

  // 5c) TEMPORARY runtime trace for the reported missing HDD transition.
  // It records only technical milestones through the existing local snapshot
  // route; no conversation, account, credential or layout content is captured.
  const traceHelperAnchor = 'function settleVisualTransition(promise, label) {';
  if (!c.includes(traceHelperAnchor)) fail('mode trace helper anchor not found');
  c = c.replace(traceHelperAnchor, `${MODE_TRACE_HELPER}\n\t\t\t${traceHelperAnchor}`);
  const cleanupAnchor = '_defineProperty(this, "cleanup", () => {';
  if (!c.includes(cleanupAnchor)) fail('mode cleanup anchor not found');
  c = c.replace(cleanupAnchor, `${cleanupAnchor}\n\t\t\t\t\treportFairyModeTrace("cleanup", { hadOverlay: Boolean(this.overlay) });`);
  const modeEnter = `const startedAt = diagnostics.start();\n\t\t\t\t\tif (!document.body || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;\n\t\t\t\t\tconst frame = this.resolveFrame();\n\t\t\t\t\tif (!frame || typeof frame.animate !== "function") return;`;
  if (!c.includes(modeEnter)) fail('mode trigger entry anchor not found');
  c = c.replace(modeEnter, `const startedAt = diagnostics.start();\n\t\t\t\t\tconst reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;\n\t\t\t\t\treportFairyModeTrace("enter", { reducedMotion, hasBody: Boolean(document.body) });\n\t\t\t\t\tif (!document.body || reducedMotion) { reportFairyModeTrace("early-return", { reason: !document.body ? "body" : "reduced-motion" }); return; }\n\t\t\t\t\tconst frame = this.resolveFrame();\n\t\t\t\t\treportFairyModeTrace("frame", { found: Boolean(frame), hasAnimate: typeof frame?.animate === "function" });\n\t\t\t\t\tif (!frame || typeof frame.animate !== "function") { reportFairyModeTrace("early-return", { reason: !frame ? "frame" : "animate" }); return; }`);
  const modeOverlay = 'ensureFairyContainer().appendChild(overlay);\n\t\t\t\t\tthis.overlay = overlay;';
  if (!c.includes(modeOverlay)) fail('mode overlay anchor not found');
  c = c.replace(modeOverlay, `${modeOverlay}\n\t\t\t\t\treportFairyModeTrace("overlay-mounted", { fromMode: overlay.getAttribute("data-from-mode") });`);
  const captureAnchor = 'const capturedFrame = this.cloneFrame(frame);';
  if (!c.includes(captureAnchor)) fail('mode capture anchor not found');
  c = c.replace(captureAnchor, `reportFairyModeTrace("capture-start");\n\t\t\t\t\t${captureAnchor}\n\t\t\t\t\treportFairyModeTrace("captured", { elapsedMs: Math.round(diagnostics.start() - startedAt) });`);
  const captureMetric = 'diagnostics.metric("transition.mode.capture", startedAt, { source_mode: overlay.getAttribute("data-from-mode") });';
  if (!c.includes(captureMetric)) fail('mode capture metric anchor not found');
  c = c.replace(captureMetric, `reportFairyModeTrace("capture-complete", { elapsedMs: Math.round(diagnostics.start() - startedAt) });\n\t\t\t\t\t${captureMetric}`);

  // 5d) Preserve the full glitch visuals but remove synchronous per-row layout
  // measurement. The trace showed 3.0-3.3s inside the first capture; offscreen
  // pruning forced rects for every chat/tree row and blocked the main thread.
  const pruneCall = 'clonedElementLists.set(clone, pruneOffscreenSubtrees(sourceElements, cloneElements));';
  if (!c.includes(pruneCall)) fail('offscreen prune call anchor not found');
  c = c.replace(pruneCall, 'clonedElementLists.set(clone, cloneElements);');
  // State synchronization used to read scrollTop/scrollLeft and form properties
  // on all ~16k nodes. The trace proves this loop, not cloneNode, costs 3.2s.
  // Restrict it to inputs and known scroll containers; every visual node stays.
  const legacyStateLoop = /for \(let index = 0; index < Math\.min\(sourceElements\.length, cloneElements\.length\); index \+= 1\) \{\n\t\t\t\t\tconst source = sourceElements\[index\];\n\t\t\t\t\tconst target = cloneElements\[index\];\n\t\t\t\t\tif \(source\.getAttribute\?\.\("data-dsh-fairy-brand-anchor"\) === "true"\) \{\n\t\t\t\t\t\ttarget\.removeAttribute\("data-dsh-fairy-brand-anchor"\);\n\t\t\t\t\t\ttarget\.removeAttribute\("data-dsh-fairy-native-new-session"\);\n\t\t\t\t\t\}\n\t\t\t\t\tif \(source\.scrollTop\) target\.scrollTop = source\.scrollTop;\n\t\t\t\t\tif \(source\.scrollLeft\) target\.scrollLeft = source\.scrollLeft;\n\t\t\t\t\tif \("value" in source && "value" in target\) target\.value = source\.value;\n\t\t\t\t\tif \("checked" in source && "checked" in target\) target\.checked = source\.checked;\n\t\t\t\t\}/;
  if (!legacyStateLoop.test(c)) fail('full-node state synchronization loop anchor not found');
  c = c.replace(legacyStateLoop, [
    'const sourceIndexes = new Map(sourceElements.map((node, index) => [node, index]));',
    'const stateSelector = \'textarea,input\';',
    'const stateSources = [...new Set([frame, ...frame.querySelectorAll(stateSelector)])];',
    'for (const source of stateSources) {',
    '\tconst target = cloneElements[sourceIndexes.get(source)];',
    '\tif (!target) continue;',
    '\t// Do not read scrollTop/scrollLeft here: even a handful of reads forces',
    '\t// a synchronous layout of the whole application. The live UI keeps its',
    '\t// own scroll state; only the inert snapshot may start at its native origin.',
    '\tif ("value" in source && "value" in target) target.value = source.value;',
    '\tif ("checked" in source && "checked" in target) target.checked = source.checked;',
    '}',
  ].join('\n\t\t\t\t\t'));

  const cloneNodeAnchor = 'const clone = frame.cloneNode(true);';
  if (!c.includes(cloneNodeAnchor)) fail('cloneNode trace anchor not found');
  c = c.replace(cloneNodeAnchor, `const cloneStarted = diagnostics.start();\n\t\t\t\t\t${cloneNodeAnchor}\n\t\t\t\t\treportFairyModeTrace("clone-node", { elapsedMs: Math.round(diagnostics.start() - cloneStarted) });`);
  const cloneElementsAnchor = 'const cloneElements = [clone, ...clone.querySelectorAll("*")];';
  if (!c.includes(cloneElementsAnchor)) fail('clone elements trace anchor not found');
  c = c.replace(cloneElementsAnchor, `${cloneElementsAnchor}\n\t\t\t\t\treportFairyModeTrace("clone-elements", { count: cloneElements.length, elapsedMs: Math.round(diagnostics.start() - cloneStarted) });`);
  const namespaceAnchor = 'namespaceCloneReferences(cloneElements);';
  if (!c.includes(namespaceAnchor)) fail('namespace trace anchor not found');
  c = c.replace(namespaceAnchor, `${namespaceAnchor}\n\t\t\t\t\treportFairyModeTrace("clone-namespace", { elapsedMs: Math.round(diagnostics.start() - cloneStarted) });`);
  const faultAnchor = 'clearClonedFairyFaultState(cloneElements);';
  if (!c.includes(faultAnchor)) fail('fault-state trace anchor not found');
  c = c.replace(faultAnchor, `${faultAnchor}\n\t\t\t\t\treportFairyModeTrace("clone-fault-state", { elapsedMs: Math.round(diagnostics.start() - cloneStarted) });`);
  const syncAnchor = 'clonedElementLists.set(clone, cloneElements);';
  if (!c.includes(syncAnchor)) fail('clone sync trace anchor not found');
  c = c.replace(syncAnchor, `reportFairyModeTrace("clone-state-sync", { elapsedMs: Math.round(diagnostics.start() - cloneStarted) });\n\t\t\t\t\t${syncAnchor}\n\t\t\t\t\treportFairyModeTrace("clone-complete", { elapsedMs: Math.round(diagnostics.start() - cloneStarted) });`);

  // 6) HDD mode/session glitch transition: 420ms read as too fast (720ms chosen).
  let durations = 0;
  c = c.replace(/const duration = 420;/g, () => {
    durations += 1;
    return 'const duration = 720;';
  });
  if (durations !== 2) fail(`expected 2 transition durations, replaced ${durations}`);

  // Keep the complete rollback-1 glitch layers but remove only the whole-frame
  // shake. Slices, colored bars, opacity flicker and hue shifts stay untouched.
  const shakeRe = /\t{5}const shakeFrames = Array\.from\([\s\S]*?\n\t{5}\}\);/;
  if (!shakeRe.test(c)) fail('whole-frame shake block not found');
  c = c.replace(shakeRe, '');

  // 7) New-session hero: claim the public brand-mark slot so the native whale is
  //    replaced by the Fairy mark. This is the only hero change; the rest of the
  //    page (composer, workspace row, headline, theme) is untouched.
  const heroBrandAnchor = /identitySettings\n(\t+)\}\)\)\);/;
  if (!heroBrandAnchor.test(c)) fail('hero brand slot anchor not found');
  c = c.replace(heroBrandAnchor, (match, ws) => [
    'identitySettings',
    ws + '})));',
    ws + 'ctx.slots.inject("conversation.hero.brand.mark", () => ctx.slots.register({',
    ws + '\tname: "conversation.hero.brand.mark",',
    ws + '\tid: "dsh-fairy-visual-hero-brand",',
    ws + '\torder: 10',
    ws + '}, () => jsx(HeroFairyBrand, {})));',
  ].join('\n'));

  // 8) Last-resort guard: a throwing apply() must not fail the renderer boot.
  const exportRe = /module\.exports = \{\s*\n\t+apply,/;
  if (!exportRe.test(c)) fail('module.exports apply anchor not found');
  c = c.replace(exportRe, 'module.exports = {\n\t\t\tapply: __fairyGuardedApply,');

  // 8) Assert the artifact carries what we think it carries.
  const assertions = [
    ['settingsScope namespaced call sites gone', !/ctx\.settingsScope\.bind\(\{\s*namespace:\s*(SETTINGS|IDENTITY_SETTINGS)_NAMESPACE/.test(c)],
    ['settingsScope probe kept inside adaptor', (c.match(/ctx\.settingsScope\.bind\(/g) || []).length === 1],
    ['adaptive factory defined once', (c.match(/function createFairySettingsScope/g) || []).length === 1],
    ['adaptive factory used twice', (c.match(/createFairySettingsScope\(ctx,/g) || []).length === 3],
    ['remote inject declared', c.includes('inject: ["slots", "sessions", "remote", "remote.settings"]')],
    ['envelope unwrap present', c.includes("'ok' in response")],
    ['session DOM fallback present', c.includes('fairyCurrentSessionId(this.sessions)')],
    ['optional session services', c.includes('sessions?.list?.subscribe?.') && c.includes('this.sessions?.binding?.(id)')],
    ['shared folded settings scope', c.includes('SETTINGS_NAMESPACE === IDENTITY_SETTINGS_NAMESPACE ? settings')],
    ['rebind observer installed', c.includes('watchFairySessionBinding(controller)')],
    ['rebind observer disposable', c.includes('cancelAnimationFrame(frame)') && c.includes('childList: true')],
    ['optimistic local settings', c.includes('const applyLocal = () => {') && c.includes('resolve(persist())')],
    ['original mode capture preserved', c.includes('transition.mode.capture') && c.includes('const duration = 720;')],
    ['temporary mode trace installed', c.includes('reportFairyModeTrace("enter"') && c.includes('reportFairyModeTrace("capture-complete"')],
    ['offscreen layout reads removed', !c.includes('clonedElementLists.set(clone, pruneOffscreenSubtrees')],
    ['scoped transition state sync', c.includes('const stateSources = [...new Set([frame, ...frame.querySelectorAll(stateSelector)])];')],
    ['transition avoids forced scroll layout', !c.includes('target.scrollTop = source.scrollTop') && !c.includes('target.scrollLeft = source.scrollLeft')],
    ['whole-frame shake removed without touching slices', !c.includes('this.frameAnimation = frame.animate(shakeFrames') && c.includes('addSlice(0, capturedFrame)')],
    ['idempotent root mode attributes', c.includes('root.getAttribute(name) !== next') && c.includes('root.hasAttribute(name)')],
    ['guarded apply exported', c.includes('apply: __fairyGuardedApply')],
    ['compat version marker', c.includes(`const FAIRY_COMPAT_VERSION = ${COMPAT_VERSION};`)],
    ['inert settings fallback', c.includes('feature degrades to defaults')],
    ['hero brand mark component', c.includes('function HeroFairyBrand')],
    ['hero brand slot claimed once', (c.match(/conversation\.hero\.brand\.mark/g) || []).length === 4],
  ];
  for (const [label, ok] of assertions) if (!ok) fail(`assertion failed: ${label}`);

  return { code: c, before, bindings, durations };
}

const checkOnly = process.argv.includes('--check');

if (!existsSync(PRISTINE)) fail(`pristine bundle missing: ${PRISTINE}`);
if (!checkOnly) {
  mkdirSync(dirname(TARGET), { recursive: true });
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
