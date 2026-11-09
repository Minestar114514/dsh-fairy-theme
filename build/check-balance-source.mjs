// Offline check: which source does the sidebar 余额 row read, and what number comes back?
//
// It drives the *deployed* host half (packages/dsh-fairy/host/balance.js) through the same
// loopback route the desktop calls, with a stub context, so a wrong balance source is caught
// without restarting DSH Desktop (the app itself applies the host half only at startup).
//
// Source order under test: the signed-in DeepSeek account grant first, then the platform API
// key in `refs.DEEPSEEK_API_KEY`, then is_available:false (which the card renders as
// `unavailable`).
//
// Usage:  node build/check-balance-source.mjs
// Exit:   0 = the route answered with a balance, 1 = it answered is_available:false
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const target = join(here, '..', 'packages', 'dsh-fairy', 'host', 'balance.js');

let routeHandler = null;
let eventHandler = null;
const cleanups = [];
const ctx = {
  effect(factory) {
    const cleanup = factory();
    if (cleanup) cleanups.push(cleanup);
  },
  on(name, listener) {
    if (name === 'session/event') eventHandler = listener;
    return () => {};
  },
  inject(_deps, callback) {
    callback({
      effect(factory) {
        const cleanup = factory();
        if (cleanup) cleanups.push(cleanup);
      },
      webServer: {
        register(route) {
          routeHandler = route.handler;
          return () => {};
        },
      },
    });
  },
};

const { apply } = await import(pathToFileURL(target).href);
apply(ctx);
if (!routeHandler) {
  console.log('FAIL: the /balance-meter route did not register');
  process.exit(1);
}

let payload = '';
await routeHandler({}, {
  writableEnded: false,
  destroyed: false,
  setHeader() {},
  end(value) {
    payload = String(value);
    this.writableEnded = true;
  },
});
cleanups.reverse().forEach((cleanup) => cleanup());

const data = JSON.parse(payload);
const balance = data?.balance;
const wallet = balance?.balance_infos?.[0];
const source = balance?.source ?? (balance?.is_available === false ? 'unavailable' : 'unknown');
const report = {
  ok: wallet !== undefined,
  source,
  row: wallet === undefined ? 'unavailable' : `¥${wallet.total_balance}`,
  todayTokens: data?.todayTokens,
  todayCost: data?.todayCost,
  band: data?.pricing?.band,
  hint: wallet === undefined ? 'the account grant and the API key both failed' : undefined,
};
console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 1);
