// Static ZZZ skin for Fairy. No mouse-following hollow, canvas, or JS animation.
// The eye artwork and shell-overlay character keep their original colors. The
// composer follows the user-approved static ZZZ reference without changing its DOM.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const watermarkBytes = readFileSync(join(here, '..', 'vendor', 'zzz-watermark.png'));
const watermark = `url("data:image/png;base64,${watermarkBytes.toString('base64')}")`;

export const FAIRY_ZZZ_CSS = String.raw`
html[data-dsh-fairy-visual] body{
  color-scheme:dark;
  --dsh-zzz-plate:linear-gradient(170deg,#f4ca25 0%,#e8c01a 45%,#c9a300 78%,#8c7101 100%);
  --dsh-zzz-weave-size:6px 6px,6px 6px,6px 6px,6px 6px;
  --dsh-zzz-weave-position:0 0,3px 3px,3px 0,0 3px;
  --dsh-zzz-weave:radial-gradient(circle at 50% 50%,rgba(255,255,255,.030) 0 1.2px,rgba(255,255,255,0) 1.36px),radial-gradient(circle at 50% 50%,rgba(255,255,255,.030) 0 1.2px,rgba(255,255,255,0) 1.36px),radial-gradient(circle at 50% 50%,rgba(0,0,0,.150) 0 1.2px,rgba(0,0,0,0) 1.36px),radial-gradient(circle at 50% 50%,rgba(0,0,0,.150) 0 1.2px,rgba(0,0,0,0) 1.36px);
  --dsh-zzz-sheen:linear-gradient(135deg,rgba(255,255,255,.009) 0%,rgba(255,255,255,0) 26%,rgba(255,255,255,.014) 44%,rgba(255,255,255,.040) 60%,rgba(255,255,255,.010) 70%,rgba(255,255,255,0) 76%,rgba(0,0,0,.062) 88%,rgba(0,0,0,.112) 100%);
  --dsh-zzz-watermark:${watermark};
  --dsh-zzz-frame:9.75px;
  --dsh-zzz-ring:#c8cc00;
  --dsh-zzz-green:#00cc0c;
  --dsh-zzz-red:#c81800;
  --dsw-alias-bg-base:#131313!important;
  --dsw-alias-bg-layer-1:#1c1c1c!important;
  --dsw-alias-bg-layer-2:#282828!important;
  --dsw-alias-bg-layer-3:#333333!important;
  --dsw-alias-bg-module-platform:#333333!important;
  --dsw-alias-bg-overlay:#202020!important;
  --dsw-alias-border-l1:#3a3a3a!important;
  --dsw-alias-border-l2:#444444!important;
  --dsw-alias-border-l3:#4a4a4a!important;
  --dsw-alias-border-l4:#525252!important;
  --dsw-alias-brand-primary:#fcdd00!important;
  --dsw-alias-brand-primary-inverted:#101010!important;
  --dsw-alias-label-primary:#f7f7f7!important;
  --dsw-alias-label-secondary:#9e9e9e!important;
  --dsw-alias-label-tertiary:#7d7d7d!important;
  --dsw-alias-label-primary-inverted:#101010!important;
  --dsw-alias-icon-primary:#f7f7f7!important;
  --dsw-alias-link:#05bbff!important;
  --dsw-alias-state-error-primary:#d02000!important;
  --dsw-alias-state-idle-primary:#6e6e6e!important;
  --dsw-alias-state-success-primary:#00cc0c!important;
  --dsw-alias-state-warn-primary:#f4570e!important;
  --dsw-alias-button-primary-fill:#fcdd00!important;
  --dsw-alias-button-primary-hover:#e2bb27!important;
  --dsw-alias-button-elevated-fill:#282828!important;
  --dsw-alias-button-floating-fill:#282828!important;
  --dsw-alias-button-floating-hover:#333333!important;
  --dsw-alias-button-ghost-active-fill:#333333!important;
  --dsw-specific-sidebar-fill:#131313!important;
  --dsw-specific-sidebar-nav-item-hover:#202020!important;
  --dsw-specific-sidebar-nav-item-active:#2c2c2c!important;
  --dsw-specific-sidebar-nav-item-active-accent:#fcdd00!important;
  --dsw-specific-input-major:#282828!important;
  --dsw-specific-menu:#282828!important;
  --dsw-specific-selector:#282828!important;
  --dsw-menu-surface-fill:#282828!important;
  --dsw-specific-bubble:#282828!important;
  --dsw-specific-tip:#242424!important;
  --dsw-alias-markdown-citation:#282828!important;
  --dsw-alias-markdown-code-block:#181818!important;
  --dsw-alias-markdown-code-block-banner:#202020!important;
  --dsw-alias-markdown-inline-code:#2c2c2c!important;
  --dsw-alias-markdown-tag:#282828!important;
  --dsw-alias-markdown-code-segment-selected:#282828!important;
  --dsw-alias-markdown-code-segment-unselected:#181818!important;
  --dsw-alias-markdown-placeholder:#282828!important;
  --dsw-alias-scrollbar-bg-l2:#3a3a3a!important;
  --dsw-alias-scrollbar-hover-l2:#585858!important;
  --dsw-shadow-lv3:none!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] body{
  color-scheme:light;
  --dsh-zzz-plate:linear-gradient(170deg,#f4ca25 0%,#e8c01a 45%,#c9a300 78%,#8c7101 100%);
  --dsh-zzz-weave:radial-gradient(circle at 50% 50%,rgba(0,0,0,.045) 0 1.2px,rgba(0,0,0,0) 1.36px),radial-gradient(circle at 50% 50%,rgba(0,0,0,.045) 0 1.2px,rgba(0,0,0,0) 1.36px),radial-gradient(circle at 50% 50%,rgba(255,255,255,.20) 0 1.2px,rgba(255,255,255,0) 1.36px),radial-gradient(circle at 50% 50%,rgba(255,255,255,.20) 0 1.2px,rgba(255,255,255,0) 1.36px);
  --dsh-zzz-sheen:linear-gradient(135deg,rgba(255,255,255,.18) 0%,rgba(255,255,255,0) 34%,rgba(255,255,255,.12) 58%,rgba(0,0,0,.028) 100%);
  --dsh-zzz-ring:#a6ad00;
  --dsw-alias-bg-base:#eeece4!important;
  --dsw-alias-bg-layer-1:#f7f5ee!important;
  --dsw-alias-bg-layer-2:#ffffff!important;
  --dsw-alias-bg-layer-3:#e6e2d6!important;
  --dsw-alias-bg-module-platform:#e6e2d6!important;
  --dsw-alias-bg-overlay:#ffffff!important;
  --dsw-alias-border-l1:#cfc9b9!important;
  --dsw-alias-border-l2:#a9a290!important;
  --dsw-alias-border-l3:#a9a290!important;
  --dsw-alias-border-l4:#a9a290!important;
  --dsw-alias-brand-primary:#c8b400!important;
  --dsw-alias-brand-primary-inverted:#101010!important;
  --dsw-alias-label-primary:#101010!important;
  --dsw-alias-label-secondary:#55524a!important;
  --dsw-alias-label-tertiary:#8a857a!important;
  --dsw-alias-label-primary-inverted:#101010!important;
  --dsw-alias-icon-primary:#101010!important;
  --dsw-alias-link:#4176e6!important;
  --dsw-alias-state-error-primary:#d02a18!important;
  --dsw-alias-state-idle-primary:#8a857a!important;
  --dsw-alias-state-success-primary:#5f8f00!important;
  --dsw-alias-state-warn-primary:#c26f00!important;
  --dsw-alias-button-primary-fill:#fcdd00!important;
  --dsw-alias-button-primary-hover:#e2bb27!important;
  --dsw-alias-button-elevated-fill:#ffffff!important;
  --dsw-alias-button-floating-fill:#ffffff!important;
  --dsw-alias-button-floating-hover:#ded8c9!important;
  --dsw-alias-button-ghost-active-fill:#d3ccba!important;
  --dsw-specific-sidebar-fill:#e6e2d6!important;
  --dsw-specific-sidebar-nav-item-hover:#ded8c9!important;
  --dsw-specific-sidebar-nav-item-active:#d3ccba!important;
  --dsw-specific-sidebar-nav-item-active-accent:#c8b400!important;
  --dsw-specific-input-major:#ffffff!important;
  --dsw-specific-menu:#f7f5ee!important;
  --dsw-menu-surface-fill:#f7f5ee!important;
  --dsw-specific-selector:#ffffff!important;
  --dsw-specific-bubble:#ffffff!important;
  --dsw-specific-tip:#fffdf6!important;
  --dsw-alias-markdown-citation:#ded8c9!important;
  --dsw-alias-markdown-code-block:#e9e4d8!important;
  --dsw-alias-markdown-code-block-banner:#ded8c9!important;
  --dsw-alias-markdown-inline-code:#ded8c9!important;
  --dsw-alias-markdown-tag:#ded8c9!important;
  --dsw-alias-markdown-code-segment-selected:#d3ccba!important;
  --dsw-alias-markdown-code-segment-unselected:#e9e4d8!important;
  --dsw-alias-markdown-placeholder:#e9e4d8!important;
  --dsw-alias-scrollbar-bg-l2:#cfc9b9!important;
  --dsw-alias-scrollbar-hover-l2:#a9a290!important;
  --dsw-shadow-lv3:none!important;
}
/* The paper and halftone live on body, but the conversation surface adds the ZZ
   watermark PNG on top of its own #131313. Measured per 6px halftone period: rows
   above CSS y=32 average 26.7, rows below average 24.8 - a ~1.9 step at exactly the
   surface's top edge, because only the lower region carries the watermark's
   translucent ink. Give body the same watermark layer, aligned identically, so both
   sides of that edge resolve to the same luminance and no line appears. */
html[data-dsh-fairy-visual] body{
  background-color:#131313!important;
  background-image:var(--dsh-zzz-watermark),var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
  background-repeat:no-repeat,no-repeat,repeat,repeat,repeat!important;
  background-size:auto 40vh,100% 100%,var(--dsh-zzz-weave-size)!important;
  background-position:50% 46%,0 0,var(--dsh-zzz-weave-position)!important;
  /* No background-attachment:fixed: this surface never scrolls (the app frame
     is overflow:hidden), so a viewport-fixed background paints exactly like the
     default while forcing Chrome to keep a fixed background layer and
     re-composite it. Dropping it is visually identical and removes the cost. */
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] body{
  background-color:#eeece4!important;
  background-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
  background-size:100% 100%,var(--dsh-zzz-weave-size)!important;
  background-position:0 0,var(--dsh-zzz-weave-position)!important;
}
html[data-dsh-fairy-visual] body>#root{background:transparent!important}
html[data-dsh-fairy-visual] .dsh-hdd-glow{display:none!important}
html[data-dsh-fairy-visual] .dsh-hdd-fx:before{
  background-image:linear-gradient(rgba(252,221,0,.025) 1.5px,transparent 1.5px),linear-gradient(90deg,rgba(252,221,0,.025) 1.5px,transparent 1.5px)!important;
  opacity:.35!important;
}
/* The user-approved ZZZ composer treatment lives at the end of this sheet so
   it wins over the upstream metal/material layers without moving its controls. */
/* The other plugin's bottom-right character is not part of this ZZZ reskin. */
html[data-dsh-fairy-visual] [data-slot="shell.overlay"]{
  --dsw-alias-label-primary:#e8f2fa;
  --dsw-alias-label-secondary:#a8bac9;
  --dsw-alias-label-tertiary:#7f93a5;
  --dsw-alias-icon-primary:#d7e7f3;
  --dsw-alias-brand-primary:#62d4ff;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-slot="shell.overlay"]{
  --dsw-alias-label-primary:#172531;
  --dsw-alias-label-secondary:#526675;
  --dsw-alias-label-tertiary:#748694;
  --dsw-alias-icon-primary:#263b4b;
  --dsw-alias-brand-primary:#1688ce;
}
/* The shell's own sidebar plate. The board inside it is #282828, but this ASIDE
   still paints the host default #1c1c1c plus a 0.5px border-right, and it is the
   element that actually touches the conversation plane - so the two values met as a
   2-physical-pixel dark run that read as a black crack. Match it to the board and
   drop the hairline; separation comes from the value step, not from a rule. */
html[data-dsh-fairy-visual] aside.dshDesktopSidebarSurface,
html[data-dsh-fairy-visual] [class*="dshDesktopSidebarSurface"]{
  background-color:#131313!important;
  border-right:0!important;
  box-shadow:none!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] aside.dshDesktopSidebarSurface,
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [class*="dshDesktopSidebarSurface"]{
  background-color:#e6e2d6!important;
}
/* Sidebar board and history card. */
html[data-dsh-fairy-visual] [data-dsh-fairy-sidebar-layer="true"]{
  /* The board paints from THESE variables, not from background-color: board-color
     #282828 plus a sheen+weave image is what measured 41-45 in the sidebar while the
     conversation paper measured 21-25. Point them at the conversation plane's own
     recipe (#131313 + watermark + sheen + weave) so both columns are literally the
     same rendering, not two shades that happen to sit next to each other. */
  --dsh-sidebar-board-color:#131313;
  --dsh-sidebar-board-image:var(--dsh-zzz-watermark),var(--dsh-zzz-sheen),var(--dsh-zzz-weave);
  --dsh-sidebar-elevation-contact:transparent;
  --dsh-sidebar-elevation-ambient:transparent;
  --dsh-sidebar-ridge-contact:#444444;
  --dsh-sidebar-ridge-highlight:#525252;
  --dsh-sidebar-ridge-face:#444444;
  --dsh-sidebar-ridge-shade:#282828;
  --dsh-sidebar-ridge-edge:#000000;
  --dsh-sidebar-ridge-cast-left:transparent;
  --dsh-sidebar-ridge-cast-right-contact:transparent;
  --dsh-sidebar-ridge-cast-right-ambient:transparent;
  /* No rule and no cast shadow on this edge. Measured causes, in order: the host's
     border-right:.5px (rasterised to a bright band), then any replacement border,
     then the soft shadow added to "hide" it - every one of them parks a 2px dark
     run at the boundary that reads as a black crack. The board colour painted on
     the layer closes the 10px strip the host leaves uncovered, and the paper simply
     meets the conversation plane by value. */
  border-right:0!important;
  /* Match the conversation plane exactly (#131313), not the #282828 card tone.
     Measured before: the sidebar board averaged 41-45 while the conversation paper
     averaged 21-26 per halftone period - an 18-level gap that made the two columns
     read as separate materials instead of one rendered surface. Same base colour,
     same weave, same watermark layer = one paper across the whole window. */
  background-color:#131313!important;
  background-image:var(--dsh-zzz-watermark),var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
  background-repeat:no-repeat,no-repeat,repeat,repeat,repeat!important;
  background-size:auto 40vh,100% 100%,var(--dsh-zzz-weave-size)!important;
  background-position:50% 46%,0 0,var(--dsh-zzz-weave-position)!important;
  /* Keep background-attachment:fixed here: this board is a narrow left column,
     so a viewport-fixed background and the default element-relative one position
     the watermark differently. The body rule above is the only surface where
     fixed is truly equivalent, because the body fills the viewport. */
  background-attachment:fixed!important;
  box-shadow:none!important;
}
html[data-dsh-fairy-visual] [data-dsh-fairy-sidebar-layer="true"]{
  clip-path:none!important;
  -webkit-clip-path:none!important;
  --dsh-sidebar-board-clip:none!important;
}
/* The history container borrows the composer's frame: same 9.75px grey band and
   22px radius, so both ZZZ surfaces are the same object at different sizes. Three
   corrections keep it seated without pixel seams against the board:
   1. equal left/right inset (the host leaves 8px vs 18px);
   2. one single radius everywhere - the host's inner ::after ring used to draw a
      second, mismatched arc just inside the 22px frame;
   3. the list fade is re-pointed at the paper colour (below).
   The sheen and inner shadow stay: the dark band was never caused by them, it was
   the host fade ending on #1c1c1c while the paper is #282828. */
html[data-dsh-fairy-visual] [data-dsh-fairy-history-surface="true"]{
  /* Same base tone as the conversation plane (#131313) plus a gentle lift, so the card
     reads as the same paper raised slightly - not a lighter material on a dark page.
     Measured before: card #282828 (median 42-46) against conversation 22-29. */
  background-color:#1b1b1b!important;
  background-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
  background-size:100% 100%,var(--dsh-zzz-weave-size)!important;
  background-position:0 0,var(--dsh-zzz-weave-position)!important;
  background-clip:padding-box!important;
  border:var(--dsh-zzz-frame) solid #3a3a3a!important;
  border-radius:22px!important;
  margin-left:0!important;
  margin-right:0!important;
  padding-bottom:0!important;
  box-sizing:border-box!important;
  box-shadow:-1px -1px 0 rgba(255,255,255,.16),1px 1px 0 rgba(0,0,0,.42),0 3px 12px rgba(0,0,0,.42)!important;
  /* No overflow:hidden here - the host scrolls the inner list, and clipping this
     container disabled scrolling entirely. The rounded corners are kept by the
     inner layers' own radii (below), not by clipping the card. */
}
html[data-dsh-fairy-visual] [data-dsh-fairy-history-surface="true"]::-webkit-scrollbar,
html[data-dsh-fairy-visual] [data-dsh-fairy-history-surface="true"] *::-webkit-scrollbar{
  width:0!important;
  height:0!important;
  display:none!important;
  background:transparent!important;
}
/* The host's decorative inner ring drew a second arc just inside the frame; with a
   thick ZZZ band that reads as a stitched outline. Remove the pseudo element's
   painting entirely instead of trying to match radius to it. */
html[data-dsh-fairy-visual] [data-dsh-fairy-history-surface="true"]::after{
  content:none!important;
  border:0!important;
  box-shadow:none!important;
  background:none!important;
}
/* The inner layers must not paint their own square surfaces over the 22px curve, so
   they are flattened to transparent and given the frame's inner radius.
   IMPORTANT: [role="tree"] is the SCROLLING container - it is excluded from
   overflow:hidden here, otherwise the history list cannot scroll at all. */
html[data-dsh-fairy-visual] [data-dsh-fairy-history-surface="true"] :is(
  [class*="_treeBody"],
  [class*="_groupSection"]
){
  background-color:transparent!important;
  background-image:none!important;
  border:0!important;
  box-shadow:none!important;
  border-radius:calc(22px - var(--dsh-zzz-frame))!important;
  overflow:hidden!important;
}
html[data-dsh-fairy-visual] [data-dsh-fairy-history-surface="true"] [role="tree"]{
  background-color:transparent!important;
  background-image:none!important;
  border:0!important;
  box-shadow:none!important;
  border-radius:calc(22px - var(--dsh-zzz-frame))!important;
  overflow-y:auto!important;
  overflow-x:hidden!important;
}
html[data-dsh-fairy-visual] [data-dsh-fairy-history-surface="true"] [role="tree"]{
  padding-bottom:4px!important;
  /* The scrolling element is the tree, so its own scrollbar is the bright vertical
     rail visible down the card's right side. Hide it here (the container-level rule
     did not reach it) while keeping the list scrollable. */
  scrollbar-width:none!important;
  -ms-overflow-style:none!important;
}
html[data-dsh-fairy-visual] [data-dsh-fairy-history-surface="true"] [role="tree"]::-webkit-scrollbar{
  width:0!important;
  height:0!important;
  display:none!important;
  background:transparent!important;
}
html[data-dsh-fairy-visual] [data-dsh-fairy-history-surface="true"] [role="tree"] [role="treeitem"]:last-child{
  margin-bottom:0!important;
}
/* The host fades the list out with a hard-coded gradient to its own page colour.
   This must track the card's actual paper (#1b1b1b since the tone alignment); the
   stale #282828 endpoint sat brighter than the card and rendered as a square patch
   at the bottom of the list, over the frame's rounded corner. */
html[data-dsh-fairy-visual] [data-dsh-fairy-history-surface="true"] [class*="_fade"]{
  background-image:linear-gradient(rgba(27,27,27,0),#1b1b1b)!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-dsh-fairy-history-surface="true"] [class*="_fade"]{
  background-image:linear-gradient(rgba(247,245,238,0),#f7f5ee)!important;
}
/* Session and nav rows are painted by their own classes, not by a token, so the
   board colour alone leaves the selected row in the old blue-grey. Selected is a
   state: ZZZ marks it with the yellow plate, everything else stays on paper. */
html[data-dsh-fairy-visual] [role="treeitem"]{
  border-radius:10px!important;
  color:#f7f7f7!important;
}
html[data-dsh-fairy-visual] [role="treeitem"][aria-selected="true"],
html[data-dsh-fairy-visual] [role="treeitem"][aria-current="page"],
html[data-dsh-fairy-visual] [role="treeitem"][class*="_selected"]{
  background-color:#e2bb27!important;
  background-image:var(--dsh-zzz-plate)!important;
  color:#101010!important;
  /* The selected row is laid out flush with the scrolling tree's clip edge, so an
     OUTER ring (0 0 0 1.5px) lost its left and right sides to overflow-x:hidden:
     the plate showed black capping only on the top and bottom arcs, and the two
     vertical sides were bare yellow. Draw the ring INSIDE the box instead - an
     inset ring is never clipped by the ancestor's scroll box, needs no margin
     (so selecting a row does not shift the text), and keeps the same weight. */
  box-shadow:inset 0 0 0 1.5px #000000!important;
}
html[data-dsh-fairy-visual] [role="treeitem"]:is([aria-selected="true"],[aria-current="page"],[class*="_selected"]) *{
  color:#101010!important;
}
html[data-dsh-fairy-visual] [role="treeitem"]:not([aria-selected="true"]):not([aria-current="page"]):not([class*="_selected"]):hover{
  background-color:#202020!important;
  background-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
}
html[data-dsh-fairy-visual] [data-dsh-fairy-history-surface="true"] [role="treeitem"]:not([aria-selected="true"]):not([aria-current="page"]):not([class*="_selected"]){
  background-color:transparent!important;
  background-image:none!important;
}
html[data-dsh-fairy-visual] [data-slot="sidebar"] [class*="_panelRow"],
html[data-dsh-fairy-visual] [data-slot="sidebar"] [class*="_panelRow"] *{
  color:#f7f7f7!important;
}
html[data-dsh-fairy-visual] [data-slot="sidebar"] [class*="_panelRow"]{
  border-radius:10px!important;
}
html[data-dsh-fairy-visual] [data-slot="sidebar"] [class*="_panelRow"]:hover{
  background-color:#202020!important;
  background-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [role="treeitem"]{color:#101010!important}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [role="treeitem"]:not([aria-selected="true"]):not([aria-current="page"]):not([class*="_selected"]):hover{
  background-color:#ded8c9!important;
  background-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-slot="sidebar"] [class*="_panelRow"],
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-slot="sidebar"] [class*="_panelRow"] *{color:#101010!important}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-slot="sidebar"] [class*="_panelRow"]:hover{
  background-color:#ded8c9!important;
  background-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-dsh-fairy-sidebar-layer="true"]{
  --dsh-sidebar-board-color:#e6e2d6;
  --dsh-sidebar-board-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave);
  --dsh-sidebar-ridge-contact:#a9a290;
  --dsh-sidebar-ridge-highlight:#cfc9b9;
  --dsh-sidebar-ridge-face:#cfc9b9;
  --dsh-sidebar-ridge-shade:#e6e2d6;
  --dsh-sidebar-ridge-edge:#a9a290;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-dsh-fairy-history-surface="true"]{
  background-color:#f7f5ee!important;
  border-color:#a9a290!important;
}
/* Yellow is a state, not a page background. */
html[data-dsh-fairy-visual] [data-dsh-fairy-native-new-session="true"]{
  background-color:#e2bb27!important;
  background-image:var(--dsh-zzz-plate)!important;
  color:#101010!important;
  border:3px solid #000000!important;
  border-radius:14px!important;
  box-shadow:0 0 0 3px #000000!important;
}
html[data-dsh-fairy-visual] [data-dsh-fairy-native-new-session="true"]:is(:hover,:focus-visible){
  background-color:#fcdd00!important;
  background-image:var(--dsh-zzz-plate)!important;
  color:#101010!important;
}
html[data-dsh-fairy-visual] [data-dsh-fairy-native-new-session="true"] *,
html[data-dsh-fairy-visual] [role="dialog"] [aria-current="page"] *,
html[data-dsh-fairy-visual] [role="dialog"] [aria-selected="true"] *{
  color:#101010!important;
}
html[data-dsh-fairy-visual] [role="dialog"] [aria-current="page"],
html[data-dsh-fairy-visual] [role="dialog"] [aria-selected="true"]{
  background-color:#e2bb27!important;
  background-image:var(--dsh-zzz-plate)!important;
  color:#101010!important;
}
/* Dialogs, menus, tooltips and third-party settings panels. */
html[data-dsh-fairy-visual] [data-slot="sidebar.settings"] [role="dialog"],
html[data-dsh-fairy-visual] [role="menu"],
html[data-dsh-fairy-visual] [role="tooltip"]{
  background-color:#282828!important;
  background-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
  color:#f7f7f7!important;
  border:1px solid #444444!important;
  border-radius:16px!important;
  box-shadow:0 8px 24px rgba(0,0,0,.35)!important;
}
html[data-dsh-fairy-visual] [data-slot="sidebar.settings"] [role="dialog"]{
  border:3px solid #000000!important;
  box-shadow:0 0 0 9.75px #444444!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-slot="sidebar.settings"] [role="dialog"],
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [role="menu"],
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [role="tooltip"]{
  background-color:#f7f5ee!important;
  color:#101010!important;
  border-color:#a9a290!important;
}
html[data-dsh-fairy-visual] [data-slot="sidebar.footer.action"] [aria-label^="DeepSeek 余额"]{
  background-color:#282828!important;
  background-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
  color:#f7f7f7!important;
  border:3px solid #000000!important;
  border-radius:16px!important;
  box-shadow:0 0 0 1px #444444!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-slot="sidebar.footer.action"] [aria-label^="DeepSeek 余额"]{
  background-color:#f7f5ee!important;
  color:#101010!important;
  border-color:#000000!important;
}
/* Shared form treatment outside the untouched composer. */
html[data-dsh-fairy-visual] body :not([data-dsh-fairy-composer-dock="true"]) :where(input,textarea,select){
  background-color:#282828!important;
  border-color:#444444!important;
  color:#f7f7f7!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] body :not([data-dsh-fairy-composer-dock="true"]) :where(input,textarea,select){
  background-color:#ffffff!important;
  border-color:#a9a290!important;
  color:#101010!important;
}
html[data-dsh-fairy-visual] body :not([data-dsh-fairy-composer-dock="true"]) :where([data-variant="primary"],[data-primary="true"]){
  background-color:#fcdd00!important;
  color:#101010!important;
}
html[data-dsh-fairy-visual] body :not([data-dsh-fairy-composer-dock="true"]) :where(button,[role="button"],[role="tab"],input,textarea,select,a):focus-visible{
  outline:3px solid #fcdd00!important;
  outline-offset:2px!important;
}
html[data-dsh-fairy-visual] body :not([data-dsh-fairy-composer-dock="true"]) ::selection{
  background:#fcdd00!important;
  color:#101010!important;
}
html[data-dsh-fairy-visual] [data-chat-flow] [class*="_bubble"]{
  background-color:#282828!important;
  border:1px solid #444444!important;
  border-radius:16px!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-chat-flow] [class*="_bubble"]{
  background-color:#ffffff!important;
  border-color:#a9a290!important;
}
/* The centre plane carries the same large, static ZZ watermark as the video.
   It is a background layer below the content, never a mouse-following overlay. */
html[data-dsh-fairy-visual] [data-dsh-fairy-background-surface="true"]{
  background-color:#131313!important;
  background-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
  background-size:100% 100%,var(--dsh-zzz-weave-size)!important;
  background-position:0 0,var(--dsh-zzz-weave-position)!important;
}
html[data-dsh-fairy-visual] :where([class*="_centerCol"],main.dshDesktopConversationSurface){
  background-color:#131313!important;
  background-image:var(--dsh-zzz-watermark),var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
  background-repeat:no-repeat,no-repeat,repeat,repeat,repeat,repeat!important;
  background-position:50% 46%,0 0,var(--dsh-zzz-weave-position)!important;
  background-size:auto 40vh,100% 100%,var(--dsh-zzz-weave-size)!important;
  color:#f7f7f7!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-dsh-fairy-background-surface="true"]{
  background-color:#eeece4!important;
  background-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
  background-size:100% 100%,var(--dsh-zzz-weave-size)!important;
  background-position:0 0,var(--dsh-zzz-weave-position)!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] :where([class*="_centerCol"],main.dshDesktopConversationSurface){
  background-color:#eeece4!important;
  background-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave),linear-gradient(rgba(238,236,228,.90),rgba(238,236,228,.90)),var(--dsh-zzz-watermark)!important;
  background-repeat:no-repeat,repeat,repeat,repeat,repeat,no-repeat,no-repeat!important;
  background-position:0 0,var(--dsh-zzz-weave-position),0 0,50% 46%!important;
  background-size:100% 100%,var(--dsh-zzz-weave-size),100% 100%,auto 40vh!important;
  color:#101010!important;
}
html[data-dsh-fairy-visual] [data-slot="main.conversation"] > [class*="_root"],
html[data-dsh-fairy-visual] [data-slot="conversation"] > [data-phase]{
  background-color:transparent!important;
  background-image:none!important;
  color:#f7f7f7!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-slot="main.conversation"] > [class*="_root"],
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-slot="conversation"] > [data-phase]{color:#101010!important}
/* The session header used to be a solid #1c1c1c slab closed by a 1px #444444 rule,
   so it ended on a hard line against the #131313 conversation plane with no
   transition. It now fades into the plane: the fill, the halftone and the sheen all
   dissolve to transparent by the bottom edge, and the rule is gone.
   The host also puts border-bottom:.5px solid var(--dsw-alias-border-l3) on the
   outer header container, not on the inner <header>; that half-pixel rasterises to
   a visible 2px rule across the column (measured at DPR 1.89), so the container is
   cleared here as well. */
html[data-dsh-fairy-visual] [data-slot="conversation"] [data-slot="conversation.session.header"],
html[data-dsh-fairy-visual] [data-slot="conversation"] [data-slot="conversation.header"],
html[data-dsh-fairy-visual] [data-slot="conversation"] [class*="_header"]{
  border-bottom:0!important;
  border-bottom-color:transparent!important;
  box-shadow:none!important;
}
/* The measured culprit: the host's ._727C8a_header carries
   border-bottom:.5px solid var(--dsw-alias-border-l3), which this theme binds to
   #4a4a4a. At DPR 1.89 that half-pixel paints a 2px #4a4a4a line right under the
   tab strip - the rule that sliced the header off from the watermark plane.
   This element is NOT inside [data-slot="conversation"] (verified: closest() returns
   null) and it has NO inner <header> child (verified), so earlier rules targeting
   '... > header' could never paint here. The fade must go on this element itself. */
html[data-dsh-fairy-visual] [class*="_727C8a_header"],
html[data-dsh-fairy-visual] [class*="_727C8a_headerBlank"]{
  border-bottom:0!important;
  border-bottom-color:transparent!important;
}
/* Measured: the header box is [280,32,1073,76] and the tab strip (y=82..108) sits
   INSIDE it, so title and tabs are one block. That block painted its own fill
   (measured 27.2 mean) while the title-bar strip above it is the frame colour
   (19.0) and the message area below is 22.8 - two hard steps, one at each edge,
   which is the "stiff seam" that survived every earlier attempt to fade the fill.
   The fix is not a smoother gradient: the header must not be a slab at all. It is
   fully transparent, so the conversation paper (and its watermark) runs unbroken
   from the top of the column to the composer. */
html[data-dsh-fairy-visual] [class*="_727C8a_header"],
html[data-dsh-fairy-visual] [class*="_727C8a_headerBlank"]{
  background-color:transparent!important;
  background-image:none!important;
  border-bottom:0!important;
  border-bottom-color:transparent!important;
  box-shadow:none!important;
}
html[data-dsh-fairy-visual] [class*="_727C8a_header"]::after{
  content:none!important;
}
/* The Windows caption row is an opaque rgb(19,19,19) strip covering the very top of
   the window. Measured in the conversation column: rows 0..58 are flat #131313 with
   ZERO texture variance (std 0.00), while from y=60 down the halftone starts
   (std 2.1-4.3). That hard edge between a flat strip and textured paper is the seam
   - the session header below it was already transparent. Clear this row so the paper
   and its watermark reach the top of the window. */
/* The 32px strip above the conversation surface had no halftone, and that missing
   texture was the visible line: measured geometry is caption row [280,0,1073,32]
   (already transparent) then conversation surface starting at y=32 with the paper
   and watermark. The opaque layer filling that strip is .dshDesktopFrame
   (rgb(19,19,19) flat). Its own fill is redundant - body and html already paint the
   ZZZ paper and halftone underneath - so clearing it lets the texture run from the
   window top edge down. */
html[data-dsh-fairy-visual] [class*="dshDesktopFrame"]{
  background-color:transparent!important;
  background-image:none!important;
}
html[data-dsh-fairy-visual] [class*="dshDesktopWindowsCaptionRow"]{
  /* Above CSS y=32 only body paints (paper + halftone, no watermark); below it the
     conversation surface adds the watermark's translucent ink, measured ~2.6 darker
     per halftone period (27.6 above vs 24.9 below) - that step is the fine line.
     A translucent black plate here reproduces the same ink level over the body paper
     that already shows through, so both sides of the edge resolve to one tone. The
     alpha was tuned against measurements: 0.125 brings the step to 0.16, i.e. below
     the perceptual threshold (~0.6/255) on this paper. */
  background-color:rgba(0,0,0,.125)!important;
  background-image:none!important;
  border-bottom:0!important;
  border-top:0!important;
  box-shadow:none!important;
}
html[data-dsh-fairy-visual] [data-slot="conversation"] [data-conversation-scroll]{
  background-color:transparent!important;
  background-image:none!important;
  color:#f7f7f7!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-slot="conversation"] [data-conversation-scroll]{color:#101010!important}
html[data-dsh-fairy-visual] [data-chat-flow]{
  color:#f7f7f7!important;
  color-scheme:dark;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-chat-flow]{color:#101010!important;color-scheme:light}
html[data-dsh-fairy-visual] [data-chat-flow] [class*="_bubble"]{
  background-color:#282828!important;
  background-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
  border:1px solid #444444!important;
  border-radius:16px!important;
  box-shadow:0 0 0 1px #000000!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-chat-flow] [class*="_bubble"]{
  background-color:#ffffff!important;
  border-color:#a9a290!important;
  box-shadow:0 0 0 1px #cfc9b9!important;
}
html[data-dsh-fairy-visual] [data-chat-flow] pre,
html[data-dsh-fairy-visual] [data-chat-flow] [class*="_codeBlock"]{
  background-color:#181818!important;
  border:1px solid #444444!important;
  border-radius:12px!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-chat-flow] pre,
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-chat-flow] [class*="_codeBlock"]{
  background-color:#e9e4d8!important;
  border-color:#cfc9b9!important;
}
html[data-dsh-fairy-visual] [data-slot="conversation"] :where([role="tab"],[aria-selected="true"],[aria-current="page"]){
  color:#fcdd00!important;
}
html[data-dsh-fairy-visual] [data-slot="conversation"] :where([aria-selected="true"],[aria-current="page"]){
  background-color:#e2bb27!important;
  background-image:var(--dsh-zzz-plate)!important;
  color:#101010!important;
}
html[data-dsh-fairy-visual] [data-slot="conversation"] :where([aria-selected="true"],[aria-current="page"]) *{color:#101010!important}
html[data-dsh-fairy-visual] [data-slot="conversation"] :where(a,[class*="_link"]){color:#05bbff!important}

/* Every paper surface uses the real four-layer 6px halftone, not a single
   element-sized radial gradient that collapses to one invisible dot. */
html[data-dsh-fairy-visual] [data-dsh-fairy-history-surface="true"],
html[data-dsh-fairy-visual] [data-slot="sidebar.settings"] [role="dialog"],
html[data-dsh-fairy-visual] [role="menu"],
html[data-dsh-fairy-visual] [role="tooltip"],
html[data-dsh-fairy-visual] [data-slot="sidebar.footer.action"] [aria-label^="DeepSeek 余额"],
html[data-dsh-fairy-visual] [data-chat-flow] [class*="_bubble"]{
  background-size:100% 100%,var(--dsh-zzz-weave-size)!important;
  background-position:0 0,var(--dsh-zzz-weave-position)!important;
  background-clip:padding-box!important;
}

/* Static ZZZ composer: grey frame, yellow-green focus ring, green send disc.
   The approved reskin restyles the live card and only hides the old painted
   material; every control, layout hook and event handler stays in place. */
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body :where([data-dsh-fairy-composer-dock="true"],[data-composer-card="true"]){
  --dsh-zzz-composer-fill:#282828;
  --dsh-zzz-composer-gap:#444444;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body [data-dsh-fairy-composer-dock="true"]{
  background-color:rgba(16,16,16,.45)!important;
  background-image:none!important;
  border-radius:20px 20px 0 0!important;
  box-shadow:none!important;
  backdrop-filter:blur(14px) saturate(180%)!important;
  -webkit-backdrop-filter:blur(14px) saturate(180%)!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body [data-dsh-fairy-composer-dock="true"] [data-dsh-fairy-composer-material="true"]{visibility:hidden!important}
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body [data-composer-card="true"]{
  position:relative!important;
  background-color:var(--dsh-zzz-composer-fill,#282828)!important;
  background-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
  background-size:100% 100%,var(--dsh-zzz-weave-size)!important;
  background-position:0 0,var(--dsh-zzz-weave-position)!important;
  background-clip:padding-box!important;
  border:var(--dsh-zzz-frame) solid var(--dsh-zzz-composer-gap,#444444)!important;
  border-radius:22px!important;
  box-shadow:-1px -1px 0 rgba(255,255,255,.40),1px 1px 0 rgba(0,0,0,.55),0 0 0 3px #000000,inset 0 0 0 .5px rgba(0,0,0,.6),inset 0 0 10px rgba(0,0,0,.35)!important;
  color:#f7f7f7!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body [data-dsh-fairy-composer-dock="true"] [data-composer-card="true"]{
  border-color:var(--dsh-zzz-composer-gap,#444444)!important;
  box-shadow:-1px -1px 0 rgba(255,255,255,.40),1px 1px 0 rgba(0,0,0,.55),0 0 0 3px #000000,inset 0 0 0 .5px rgba(0,0,0,.6),inset 0 0 10px rgba(0,0,0,.35)!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body [data-composer-card="true"]::before{content:none!important}
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body [data-composer-card="true"]::after,
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body [data-composer-card="true"][data-dsh-fairy-composer-attachments-active="true"]::after{content:none!important}
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body [data-composer-card="true"]:focus-within{
  border-color:var(--dsh-zzz-composer-gap,#444444)!important;
  box-shadow:-1px -1px 0 rgba(255,255,255,.40),1px 1px 0 rgba(0,0,0,.55),0 0 0 5px #000000,inset 0 0 0 .5px rgba(0,0,0,.6),inset 0 0 10px rgba(0,0,0,.35)!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body [data-composer-card="true"]:focus-within::after{
  content:""!important;
  position:absolute!important;
  z-index:12!important;
  inset:calc(-1 * var(--dsh-zzz-frame) - 4px)!important;
  border:4px solid var(--dsh-zzz-ring)!important;
  border-radius:26px!important;
  background:transparent!important;
  box-shadow:none!important;
  pointer-events:none!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body [data-composer-card="true"] :where([data-input-scroll],textarea){
  background:transparent!important;
  background-image:none!important;
  border-color:transparent!important;
  box-shadow:none!important;
  outline:0!important;
  color:#f7f7f7!important;
  caret-color:#fcdd00!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body [data-composer-card="true"] textarea::placeholder{color:#9e9e9e!important;opacity:1!important}
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body [data-composer-card="true"] button:not([class*="_primary"]){
  background:#0b0b0b!important;
  background-image:none!important;
  color:#dcdcdc!important;
  border:0!important;
  border-radius:8px!important;
  box-shadow:none!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body [data-composer-card="true"] button:not([class*="_primary"]):hover{background:#1a1a1a!important;color:#f7f7f7!important}
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body [data-composer-card="true"] button[class*="_primary"],
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body [data-dsh-fairy-send-button]{
  background:var(--dsh-zzz-green)!important;
  background-image:none!important;
  color:#0b0b0b!important;
  border:4px solid #0b0b0b!important;
  border-radius:999px!important;
  corner-shape:round!important;
  box-shadow:none!important;
  box-sizing:border-box!important;
  display:grid!important;
  place-items:center!important;
  line-height:1!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body [data-composer-card="true"] button[class*="_primary"] svg,
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body [data-dsh-fairy-send-button] svg{color:#0b0b0b!important;stroke:currentColor!important}
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body [data-composer-card="true"] button[class*="_primary"]:is([aria-label*="停止"],[aria-label*="Stop"],[aria-label*="stop"],:has(svg rect)),
html[data-dsh-fairy-visual][data-dsh-fairy-theme] body [data-dsh-fairy-send-button]:is([aria-label*="停止"],[aria-label*="Stop"],[aria-label*="stop"],:has(svg rect)){background:var(--dsh-zzz-red)!important}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] body :where([data-dsh-fairy-composer-dock="true"],[data-composer-card="true"]){--dsh-zzz-composer-fill:#f7f5ee;--dsh-zzz-composer-gap:#a9a290}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] body [data-dsh-fairy-composer-dock="true"]{background-color:rgba(247,245,238,.72)!important}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] body [data-composer-card="true"]{color:#101010!important}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] body [data-composer-card="true"] :where([data-input-scroll],textarea){color:#101010!important;caret-color:#8c8100!important}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] body [data-composer-card="true"] textarea::placeholder{color:#55524a!important}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] body [data-composer-card="true"] button:not([class*="_primary"]){background:#ffffff!important;color:#101010!important}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] body [data-composer-card="true"] button:not([class*="_primary"]):hover{background:#e6e2d6!important;color:#101010!important}
`;
