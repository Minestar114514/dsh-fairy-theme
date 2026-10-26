// dsh-fairy-identity — host half only: declares the `fairy-identity` settings
// namespace (0.2.x derives a plugin's settings surface from its `Config` schema).
// The visual client reads this namespace to render the assistant identity.
import z from '@deepseek-ai/schemastery';

export const name = 'dsh-fairy-identity';

export const Config = z.object({
  mode: z.union(['ling', 'zhe', 'custom']).default('ling').volatile(),
  customName: z.string().default('').volatile(),
  secondAssistant: z.string().default('').volatile(),
  household: z.array(z.string()).default([]).volatile(),
});

export function apply(ctx) {
  try {
    ctx.logger?.info?.('fairy-identity host: settings namespace "fairy-identity" active');
  } catch (ignored) {
    void ignored;
  }
}
