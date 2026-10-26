// dsh-fairy-visual — host half.
//
// The visual itself lives in the client half (lib/client.js). That artifact is
// built by `Fairy-Deploy/fairy-suite/build/compat-client.mjs` from the pristine
// upstream bundle plus a runtime-adaptive compatibility layer, so a DSH update
// degrades a probe instead of failing the renderer boot.
//
// 0.2.x removed the old `settingsNamespace()` / `ctx.settings.register()` API:
// a plugin's settings surface is now its declared `Config` schema, projected
// over the profile patch layer by the settings service. The client half reads
// and writes that same namespace through `ctx.remote.settings` (0.2.x) or
// `ctx.settingsScope` (0.1.x) — see the compat layer in the built bundle.
import z from '@deepseek-ai/schemastery';
import { createFairyDiagnostics } from './diagnostics.js';

const FAIRY_VISUAL_SETTINGS_VERSION = 2;
const diagnostics = createFairyDiagnostics('dsh-fairy-visual');

export const name = 'dsh-fairy-visual';

export const Config = z.object({
  version: z.number().step(1).default(FAIRY_VISUAL_SETTINGS_VERSION).volatile(),
  enabled: z.boolean().default(false).volatile(),
  theme: z.union(['dark', 'light']).default('dark').volatile(),
  mascotVisible: z.boolean().default(true).volatile(),
  mascotScale: z.number().step(0.01).min(0.55).max(1).default(1).volatile(),
  mascotAnimationSpeed: z.union([z.const(0.7), z.const(1), z.const(1.5)]).default(1).volatile(),
  powerMode: z.union(['normal', 'low-power']).default('normal').volatile(),
  composerDockHeight: z.number().step(1).min(132).max(420).default(132).volatile(),
});

export function apply(ctx) {
  // Never let the host half take the app down: a throwing apply() disables only
  // this plugin row.
  try {
    diagnostics.info('apply', { surface: 'host' });
    ctx.logger?.info?.('fairy-visual host: client half + settings namespace "fairy-visual" active');
  } catch (error) {
    try {
      ctx.logger?.warn?.('fairy-visual host: apply failed', error);
    } catch (ignored) {
      void ignored;
    }
  }
}
