// Static ZZZ skin for Fairy. No mouse-following hollow, canvas, or JS animation.
// The composer, eye artwork and shell-overlay character keep their original colors.
export const FAIRY_ZZZ_CSS = String.raw`
html[data-dsh-fairy-visual] body{
  color-scheme:dark;
  --dsh-zzz-plate:linear-gradient(170deg,#f4ca25 0%,#e8c01a 45%,#c9a300 78%,#8c7101 100%);
  --dsh-zzz-weave:radial-gradient(circle at 1px 1px,rgba(255,255,255,.030) 0 1.2px,rgba(255,255,255,0) 1.36px);
  --dsh-zzz-sheen:linear-gradient(135deg,rgba(255,255,255,.009) 0%,rgba(255,255,255,0) 26%,rgba(255,255,255,.014) 44%,rgba(255,255,255,.040) 60%,rgba(255,255,255,.010) 70%,rgba(255,255,255,0) 76%,rgba(0,0,0,.062) 88%,rgba(0,0,0,.112) 100%);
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
  --dsh-zzz-weave:radial-gradient(circle at 1px 1px,rgba(0,0,0,.045) 0 1.2px,rgba(0,0,0,0) 1.36px);
  --dsh-zzz-sheen:linear-gradient(135deg,rgba(255,255,255,.18) 0%,rgba(255,255,255,0) 34%,rgba(255,255,255,.12) 58%,rgba(0,0,0,.028) 100%);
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
html[data-dsh-fairy-visual] body{
  background-color:#131313!important;
  background-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
  background-size:100% 100%,6px 6px!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] body{
  background-color:#eeece4!important;
  background-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
  background-size:100% 100%,6px 6px!important;
}
html[data-dsh-fairy-visual] body>#root{background:transparent!important}
html[data-dsh-fairy-visual] .dsh-hdd-glow{display:none!important}
html[data-dsh-fairy-visual] .dsh-hdd-fx:before{
  background-image:linear-gradient(rgba(252,221,0,.025) 1.5px,transparent 1.5px),linear-gradient(90deg,rgba(252,221,0,.025) 1.5px,transparent 1.5px)!important;
  opacity:.35!important;
}
/* Restore the entire original composer token surface: no ZZZ reskin inside it. */
html[data-dsh-fairy-visual] [data-dsh-fairy-composer-dock="true"]{
  --dsw-alias-bg-base:#07101c;
  --dsw-alias-bg-layer-1:#0a1828;
  --dsw-alias-bg-layer-2:#0e243d;
  --dsw-alias-bg-layer-3:#143553;
  --dsw-alias-bg-module-platform:#0b1e34;
  --dsw-alias-bg-overlay:#102944;
  --dsw-alias-label-primary:#e8f2fa;
  --dsw-alias-label-secondary:#a8bac9;
  --dsw-alias-label-tertiary:#7f93a5;
  --dsw-alias-icon-primary:#d7e7f3;
  --dsw-alias-border-l1:rgba(126,220,255,.3);
  --dsw-alias-border-l2:rgba(126,220,255,.2);
  --dsw-alias-brand-primary:#62d4ff;
  --dsw-alias-button-primary-fill:#1688ce;
  --dsw-alias-button-primary-hover:#2aa9e8;
  --dsw-specific-sidebar-fill:transparent;
  --dsw-specific-sidebar-nav-item-hover:#0e243d;
  --dsw-specific-sidebar-nav-item-active:#143553;
  --dsw-specific-sidebar-nav-item-active-accent:#267fc4;
  --dsw-specific-input-major:#0a1c30;
  --dsw-specific-menu:#0e243d;
  --dsw-specific-selector:#0e243d;
  --dsw-specific-bubble:#103052;
  --dsw-specific-tip:#0e243d;
  --dsw-alias-button-elevated-fill:#103052;
  --dsw-alias-button-floating-fill:#103052;
  --dsw-alias-button-floating-hover:#17456f;
  --dsw-alias-button-ghost-active-fill:#17456f;
  --dsw-alias-markdown-citation:#103052;
  --dsw-alias-markdown-code-block:#0a1c30;
  --dsw-alias-markdown-code-block-banner:#0a1c30;
  --dsw-alias-markdown-inline-code:#103052;
  --dsw-alias-markdown-tag:#103052;
  --dsw-alias-markdown-code-segment-selected:#103052;
  --dsw-alias-markdown-code-segment-unselected:#0a1c30;
  --dsw-alias-markdown-placeholder:#0e243d;
  --dsw-alias-scrollbar-bg-l2:#143553;
  --dsw-alias-scrollbar-hover-l2:#267fc4;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-dsh-fairy-composer-dock="true"]{
  --dsw-alias-bg-base:#f7fafc;
  --dsw-alias-bg-layer-1:#fff;
  --dsw-alias-bg-layer-2:#edf4f8;
  --dsw-alias-bg-layer-3:#dfebf3;
  --dsw-alias-bg-module-platform:#f3f7fa;
  --dsw-alias-bg-overlay:#fff;
  --dsw-alias-label-primary:#172531;
  --dsw-alias-label-secondary:#526675;
  --dsw-alias-label-tertiary:#748694;
  --dsw-alias-icon-primary:#263b4b;
  --dsw-alias-border-l1:rgba(32,111,149,.24);
  --dsw-alias-border-l2:rgba(32,91,122,.14);
  --dsw-alias-brand-primary:#1688ce;
  --dsw-alias-button-primary-fill:#1688ce;
  --dsw-alias-button-primary-hover:#0f78b8;
  --dsw-specific-sidebar-fill:#f3f7fa;
  --dsw-specific-sidebar-nav-item-hover:#e9f1f6;
  --dsw-specific-sidebar-nav-item-active:#dcebf5;
  --dsw-specific-sidebar-nav-item-active-accent:#1688ce;
  --dsw-specific-input-major:#fff;
  --dsw-specific-menu:#fff;
  --dsw-specific-selector:#fff;
  --dsw-specific-bubble:#e7f2f9;
  --dsw-specific-tip:#fff;
  --dsw-alias-button-elevated-fill:#fff;
  --dsw-alias-button-floating-fill:#fff;
  --dsw-alias-button-floating-hover:#e5f0f7;
  --dsw-alias-button-ghost-active-fill:#dcebf5;
  --dsw-alias-markdown-citation:#e7f2f9;
  --dsw-alias-markdown-code-block:#f0f5f8;
  --dsw-alias-markdown-code-block-banner:#e8f0f5;
  --dsw-alias-markdown-inline-code:#e7f2f9;
  --dsw-alias-markdown-tag:#e7f2f9;
  --dsw-alias-markdown-code-segment-selected:#e1edf5;
  --dsw-alias-markdown-code-segment-unselected:#f0f5f8;
  --dsw-alias-markdown-placeholder:#eaf1f5;
  --dsw-alias-scrollbar-bg-l2:#dfebf3;
  --dsw-alias-scrollbar-hover-l2:#1688ce;
}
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
/* Sidebar board and history card. */
html[data-dsh-fairy-visual] [data-dsh-fairy-sidebar-layer="true"]{
  --dsh-sidebar-board-color:#282828;
  --dsh-sidebar-board-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave);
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
  border-right:3px solid #000000!important;
}
html[data-dsh-fairy-visual] [data-dsh-fairy-sidebar-layer="true"]{
  clip-path:none!important;
  -webkit-clip-path:none!important;
  --dsh-sidebar-board-clip:none!important;
}
html[data-dsh-fairy-visual] [data-dsh-fairy-history-surface="true"]{
  background-color:#282828!important;
  background-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
  border:1px solid #444444!important;
  border-radius:16px!important;
  box-shadow:0 4px 16px rgba(0,0,0,.24)!important;
}
html[data-dsh-fairy-visual] [data-dsh-fairy-history-surface="true"]::after{
  border-radius:14px!important;
  box-shadow:none!important;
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
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-dsh-fairy-history-surface="true"]{background-color:#f7f5ee!important}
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
/* The conversation is an actual painted surface, not just a token alias. Keep
   the composer, mascot and other-plugin overlays outside these content rules. */
html[data-dsh-fairy-visual] [data-dsh-fairy-background-surface="true"],
html[data-dsh-fairy-visual] [data-slot="conversation"] > [data-phase]{
  background-color:#131313!important;
  background-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
  background-size:100% 100%,6px 6px!important;
  color:#f7f7f7!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-dsh-fairy-background-surface="true"],
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-slot="conversation"] > [data-phase]{
  background-color:#eeece4!important;
  background-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
  color:#101010!important;
}
html[data-dsh-fairy-visual] [data-slot="conversation"] [data-slot="conversation.session.header"] > header,
html[data-dsh-fairy-visual] [data-slot="conversation"] [data-slot="conversation.header"] > header{
  background-color:#1c1c1c!important;
  background-image:var(--dsh-zzz-sheen),var(--dsh-zzz-weave)!important;
  border-bottom:1px solid #444444!important;
  box-shadow:none!important;
}
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-slot="conversation"] [data-slot="conversation.session.header"] > header,
html[data-dsh-fairy-visual][data-dsh-fairy-theme="light"] [data-slot="conversation"] [data-slot="conversation.header"] > header{
  background-color:#f7f5ee!important;
  border-bottom-color:#cfc9b9!important;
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
html[data-dsh-fairy-visual] [data-slot="conversation"] a{color:#fcdd00!important}
`;
