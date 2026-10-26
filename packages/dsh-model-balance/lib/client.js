window.__ModuleLoader__.load({
  id: 'dsh-model-balance',
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
    const React = require('react');
    const jsxRuntime = require('react/jsx-runtime');

    /**
     * Balance reader plus one small UI entry point.
     *
     * The first attempt decorated `conversation.input.model.label` and took the whole
     * model list down to bare group headers. This version registers on
     * `sidebar.footer.action` instead — the exact slot dsh-balance-meter already uses in
     * this profile, so it is a known-good surface. Nothing here touches the picker.
     */
    const inject = ['slots', 'connection'];
    const ROUTE = '/model-balance';
    const SCOPE = '/api';
    const SERVICE = 'channel-pack';
    const POLL_MS = 5 * 60_000;

    /** Channels that report something other than a plain credit count. */
    const UNITS = { cline: 'dollars', zcode: 'tokens', gemini: 'quota' };

    const state = {
      at: 0,
      channels: {},
      errors: {},
      units: {},
      deepseek: null,
      comboHeads: {},
      providers: [],
      usage: null,
    };

    const listeners = new Set();
    function subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
    function emit() {
      for (const listener of [...listeners]) {
        try {
          listener();
        } catch {
          /* one listener must not break the others */
        }
      }
    }

    function patch(next) {
      Object.assign(state, next);
      emit();
    }

    // ── formatting ─────────────────────────────────────────────────────────────
    function compact(value) {
      if (!Number.isFinite(value)) return '?';
      if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
      if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(value >= 10_000 ? 0 : 1)}k`;
      return Number.isInteger(value) ? String(value) : value.toFixed(2);
    }
    function formatAmount(total, unit) {
      if (!Number.isFinite(total)) return null;
      if (unit === 'dollars') return `$${total.toFixed(2)}`;
      if (unit === 'tokens') return `${compact(total)} tok`;
      if (unit === 'quota') return `${compact(total)} 次`;
      return `${compact(total)} 积分`;
    }
    function formatDeepseek(info) {
      if (!info?.available || !Number.isFinite(info.total)) return null;
      return `${info.currency === 'USD' ? '$' : '¥'}${info.total.toFixed(2)}`;
    }

    // ── host snapshot ──────────────────────────────────────────────────────────
    async function loadSnapshot() {
      try {
        const response = await fetch(ROUTE, { signal: AbortSignal.timeout(15_000) });
        if (!response.ok) return;
        const body = await response.json();
        patch({
          at: body.at ?? 0,
          channels: body.channels ?? {},
          errors: body.errors ?? {},
          units: body.units ?? {},
          deepseek: body.deepseek ?? null,
          comboHeads: body.comboHeads ?? {},
          providers: Array.isArray(body.providers) ? body.providers : [],
          usage: body.usage ?? null,
        });
      } catch {
        /* stays without numbers */
      }
    }

    /**
     * One channel-pack RPC over the page's authenticated transport.
     *
     * `connection.rpc` is an OBJECT whose `call(channel, endpoint, payload, signal)`
     * posts `{type:'client-request', rpcId, method: endpoint, payload}` to
     * `/api/<endpoint>` (createWebConnectionRpc in @deepseek-ai/dsh-client-connection).
     * It is deliberately not a function.
     */
    async function callRpc(connection, method, payload, signal) {
      const request = { method, payload };
      const rpc = connection?.rpc;
      if (typeof rpc?.call === 'function') return rpc.call(SCOPE, SERVICE, request, signal);
      if (typeof rpc === 'function') return rpc(SCOPE, SERVICE, request, signal);
      throw new Error('connection.rpc unavailable');
    }

    /** Resolve the connection service, tolerating a service that is not ready yet. */
    function resolveConnection(ctx) {
      for (const read of [() => ctx.connection, () => ctx.get?.('connection')]) {
        try {
          const found = read();
          if (found && typeof found.rpc?.call === 'function') return found;
          if (found && typeof found.rpc === 'function') return found;
        } catch {
          /* service not provided yet */
        }
      }
      return null;
    }

    /** Ask the channel pack for every account's remaining balance. */
    async function pollBalances(connection) {
      const channels = {};
      const errors = {};
      const units = {};
      for (const provider of state.providers) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 45_000);
        try {
          const result = await callRpc(connection, 'credits.balances', { provider }, controller.signal);
          if (result?.ok === false) errors[provider] = String(result?.error?.message ?? result?.error?.code ?? 'rpc-failed').slice(0, 120);
          const value = result?.ok === true ? result.value : result;
          const accounts = value?.accounts;
          if (Array.isArray(accounts)) {
            let total = 0;
            let known = false;
            for (const account of accounts) {
              const amount = account?.balance?.total;
              if (Number.isFinite(amount)) {
                total += amount;
                known = true;
              }
            }
            if (known) channels[provider] = total;
            for (const account of accounts) {
              if (account?.error && !errors[provider]) errors[provider] = String(account.error).slice(0, 120);
            }
          }
          units[provider] = UNITS[provider] ?? 'credits';
        } catch (error) {
          errors[provider] = String(error?.message ?? error).slice(0, 120);
        } finally {
          clearTimeout(timer);
        }
      }
      patch({ channels, errors, units, at: Date.now() });
      try {
        await fetch(ROUTE, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channels, errors, units }),
          signal: AbortSignal.timeout(10_000),
        });
      } catch {
        /* persistence is a convenience */
      }
    }

    // ── the detail panel: plain DOM, fixed position, cannot be clipped ─────────
    const PANEL_ID = 'dsh-model-balance-panel';
    function closePanel() {
      document.getElementById(PANEL_ID)?.remove();
    }
    function openPanel() {
      if (document.getElementById(PANEL_ID)) {
        closePanel();
        return;
      }
      const panel = document.createElement('div');
      panel.id = PANEL_ID;
      panel.style.cssText = [
        'position:fixed', 'right:16px', 'bottom:96px', 'z-index:2147483000',
        'min-width:300px', 'max-width:400px', 'max-height:62vh', 'overflow:auto',
        'background:var(--dsw-alias-bg-elevated,#1f2430)', 'color:var(--dsw-alias-text-primary,#e6e8ee)',
        'border:1px solid rgba(255,255,255,.16)', 'border-radius:10px', 'padding:12px 14px',
        'font-size:12px', 'line-height:1.6', 'box-shadow:0 8px 28px rgba(0,0,0,.45)',
      ].join(';');

      const rows = [];
      rows.push('<div style="font-weight:600;margin-bottom:8px">余额 / 今日用量</div>');
      rows.push(`<div style="display:flex;justify-content:space-between;gap:12px"><span>DeepSeek 官方</span><b>${formatDeepseek(state.deepseek) ?? '不可用'}</b></div>`);
      for (const provider of state.providers) {
        const amount = state.channels[provider];
        const value = Number.isFinite(amount) ? formatAmount(amount, state.units[provider]) : (state.errors[provider] ? '查询失败' : '—');
        const usage = state.usage?.byProvider?.[provider];
        const detail = usage
          ? `<span style="opacity:.5"> · ${usage.requests}次${usage.errors ? `/错${usage.errors}` : ''}${usage.avgTtftMs ? ` ${usage.avgTtftMs}ms` : ''}</span>`
          : '';
        rows.push(`<div style="display:flex;justify-content:space-between;gap:12px;padding:1px 0"><span>${provider}${detail}</span><b style="white-space:nowrap">${value}</b></div>`);
      }
      const failed = Object.entries(state.errors).filter(([, reason]) => reason);
      if (failed.length) {
        rows.push('<div style="margin-top:8px;opacity:.55;font-size:11px;word-break:break-all">' + failed.map(([provider, reason]) => `${provider}: ${reason}`).join('<br>') + '</div>');
      }
      if (state.at) rows.push(`<div style="margin-top:8px;opacity:.45">更新于 ${new Date(state.at).toLocaleTimeString()}</div>`);
      rows.push('<div style="margin-top:10px;text-align:right"><button data-close style="cursor:pointer;background:none;border:1px solid rgba(255,255,255,.22);color:inherit;border-radius:6px;padding:3px 12px">关闭</button></div>');
      panel.innerHTML = rows.join('');
      panel.querySelector('[data-close]')?.addEventListener('click', closePanel);
      document.body.appendChild(panel);
    }

    const buttonStyle = {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 4,
      cursor: 'pointer',
      background: 'none',
      border: 0,
      color: 'inherit',
      font: 'inherit',
      padding: 0,
      opacity: 0.85,
    };

    /** Sidebar footer entry: shows the DeepSeek balance, opens the full panel. */
    function BalanceFooterAction() {
      // This slot is a real React component (dsh-balance-meter uses hooks here), so a
      // subscription is safe — without it the label froze at its first render and every
      // balance that arrived afterwards never reached the screen.
      const [, force] = React.useState(0);
      React.useEffect(() => subscribe(() => force((value) => value + 1)), []);
      try {
        const deepseek = formatDeepseek(state.deepseek);
        const known = state.providers.filter((provider) => Number.isFinite(state.channels[provider])).length;
        const label = deepseek ?? (known ? `${known} 个渠道` : '查询中…');
        return jsxRuntime.jsx('button', {
          type: 'button',
          style: buttonStyle,
          title: '点击查看各渠道余额与今日用量',
          onClick: (event) => {
            event.preventDefault?.();
            event.stopPropagation?.();
            openPanel();
          },
          children: `余额 ${label}`,
        });
      } catch {
        return null;
      }
    }

    function apply(ctx) {
      // No UI here on purpose. `dsh-balance-meter` already renders the DeepSeek balance in
      // the sidebar footer with more detail (balance / tokens / cost / pricing band), and a
      // second "余额 ¥xx" button next to it is duplicate chrome the user asked to remove.
      //
      // This half is now a pure collector: it reads the per-channel credits over the
      // authenticated connection and persists them, so the numbers can be baked into the
      // combo names (where the user actually wanted them) without touching any slot.
      void ctx;

      let timer = null;
      const run = async () => {
        await loadSnapshot();
        let connection = resolveConnection(ctx);
        for (let attempt = 0; connection === null && attempt < 20; attempt += 1) {
          await new Promise((resolve) => setTimeout(resolve, 500));
          connection = resolveConnection(ctx);
        }
        if (connection) {
          await pollBalances(connection);
        } else {
          const errors = { ...state.errors, __transport: 'connection service unavailable' };
          patch({ errors });
          try {
            await fetch(ROUTE, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ channels: state.channels, errors, units: state.units }),
              signal: AbortSignal.timeout(10_000),
            });
          } catch {
            /* persistence is a convenience */
          }
        }
      };
      ctx.effect(() => {
        void run();
        timer = setInterval(() => {
          if (document.visibilityState === 'visible') void run();
        }, POLL_MS);
        return () => {
          clearInterval(timer);
          closePanel();
        };
      }, 'dsh-model-balance: polling');
    }

    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  },
});
