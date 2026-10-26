// Compatibility entry point.
//
// The host plugin used to ship as `lib/index.js` (that was the layout of the
// hand-placed package this bundle replaces). DSH's module resolver may still ask
// for that path from a package manifest it cached earlier in the process, and a
// missing path there fails the plugin import. Keeping `lib/index.js` as a thin
// re-export means the row activates with no restart.
export { Config, apply, name } from '../index.js';
