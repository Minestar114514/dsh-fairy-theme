/**
 * dsh-model-balance — host half.
 *
 * Two jobs:
 *  1. GET  /model-balance  → everything the label needs: per-channel balances (last
 *     snapshot pushed by the browser half), DeepSeek official balance, the combo→head
 *     provider map (so a combo row can show *its own* channel's balance), and today's
 *     per-provider usage out of channel-pack's token ledger.
 *  2. POST /model-balance  → the browser half pushes the `credits.balances` result here.
 *     It is kept in memory *and* persisted, so the numbers stay readable from disk even
 *     when no browser page is open.
 *
 * The route deliberately lives outside `/api`: the kernel's `/api` prefix runs the
 * connection service's admission check, which needs a browser-auth cookie that no local
 * script has. `/model-balance` is a plain loopback route (same trick dsh-balance-meter
 * uses), so CLI tooling can read the snapshot without touching credentials.
 *
 * @module dsh-model-balance
 */
import { readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { allowLocal, optionalConnection } from './guard.js';

const DSH_HOME = process.env.DSH_HOME || join(homedir(), '.dsh');
const SETTINGS = join(DSH_HOME, 'our-free-model', 'settings.json');
const LEDGER = join(DSH_HOME, 'channel-pack', 'token-ledger.json');
const STATE = join(DSH_HOME, 'channel-pack', 'state.json');
const CREDENTIALS = join(DSH_HOME, '.credentials.yaml');
// The canonical snapshot lives in the active DSH home. A legacy workspace mirror
// is opt-in so public installs never read or write a developer-specific path.
const SNAPSHOTS = [join(DSH_HOME, 'model-balance-snapshot.json')];
if (process.env.FAIRY_BALANCE_MIRROR_FILE) SNAPSHOTS.push(process.env.FAIRY_BALANCE_MIRROR_FILE);
const ROUTE = '/model-balance';
const BALANCE_URL = 'https://api.deepseek.com/user/balance';
const BALANCE_TTL_MS = 60_000;

const json = (name) => {
  try {
    return JSON.parse(readFileSync(join(DSH_HOME, name), 'utf8'));
  } catch {
    return null;
  }
};

/** Read a file that may legitimately be absent. */
const text = (path) => {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
};

/** The channel a bridge id belongs to: `tokenrouter/loomy/X` → `loomy`, `deepseek-ai/X` → `deepseek-ai`. */
function providerOf(modelId) {
  const id = String(modelId ?? '');
  if (!id) return null;
  return id.startsWith('tokenrouter/') ? id.split('/')[1] ?? null : id.split('/')[0] ?? null;
}

/** combo id → the channel its head link belongs to, so a combo row shows its own balance. */
function comboHeads() {
  const settings = json('our-free-model/settings.json');
  const map = {};
  for (const combo of settings?.combos ?? []) {
    const head = Array.isArray(combo.models) ? combo.models[0] : undefined;
    const provider = providerOf(head);
    if (combo.id && provider) map[combo.id] = provider;
  }
  return map;
}

/** Providers that actually have an account, so the browser half polls only what can answer. */
function providers() {
  const state = json('channel-pack/state.json');
  const seen = new Set();
  for (const account of state?.accounts ?? []) {
    if (account?.provider) seen.add(account.provider);
  }
  return [...seen].sort();
}

/** Today's per-provider usage from the channel-pack token ledger (`gateway|provider|account|model`). */
function usageToday() {
  const ledger = json('channel-pack/token-ledger.json');
  const days = ledger?.days ?? {};
  const key = Object.keys(days).sort().at(-1);
  if (!key) return { date: null, byProvider: {} };
  // A null-prototype map: the key is a provider id read from a JSON file, and a ledger
  // entry named `__proto__` / `constructor` would otherwise write straight onto
  // Object.prototype (`byProvider[provider] ??= {...}` plus `+=` on its fields).
  const byProvider = Object.create(null);
  for (const [entryKey, row] of Object.entries(days[key] ?? {})) {
    const [, provider] = entryKey.split('|');
    if (!provider) continue;
    // Still skip keys that are only meaningful to the prototype chain, so a hostile
    // ledger cannot pollute `Object.keys` output for consumers that expect plain data.
    if (provider === '__proto__' || provider === 'constructor' || provider === 'prototype') continue;
    const bucket = (byProvider[provider] ??= { requests: 0, errors: 0, inputTokens: 0, outputTokens: 0, ttftSumMs: 0, ttftCount: 0, tpsSum: 0, tpsCount: 0 });
    bucket.requests += Number(row.requests) || 0;
    bucket.errors += Number(row.errors) || 0;
    bucket.inputTokens += Number(row.inputTokens) || 0;
    bucket.outputTokens += Number(row.outputTokens) || 0;
    bucket.ttftSumMs += Number(row.ttftSumMs) || 0;
    bucket.ttftCount += Number(row.ttftCount) || 0;
    bucket.tpsSum += Number(row.tpsSum) || 0;
    bucket.tpsCount += Number(row.tpsCount) || 0;
  }
  for (const bucket of Object.values(byProvider)) {
    bucket.avgTtftMs = bucket.ttftCount ? Math.round(bucket.ttftSumMs / bucket.ttftCount) : null;
    bucket.avgTps = bucket.tpsCount ? Math.round(bucket.tpsSum / bucket.tpsCount) : null;
  }
  // Back to a plain object so JSON.stringify and the client's own `?? {}` handling see
  // familiar data, not a null-prototype map.
  return { date: key, byProvider: { ...byProvider } };
}

/** Last snapshot pushed by a browser page, loaded from disk on first use. */
let snapshot = null;
function loadSnapshot() {
  if (snapshot) return snapshot;
  for (const path of SNAPSHOTS) {
    const raw = text(path);
    if (!raw) continue;
    try {
      snapshot = JSON.parse(raw);
      return snapshot;
    } catch {
      /* keep looking */
    }
  }
  snapshot = { at: 0, channels: {} };
  return snapshot;
}

function persist(next) {
  snapshot = next;
  // A per-write unique temp name: two POSTs overlapping used to share `<path>.tmp`, so
  // they raced on the same file and the rename could publish a half-written snapshot or
  // fail with ENOENT after the other request consumed it.
  const suffix = `${process.pid}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  for (const path of SNAPSHOTS) {
    const temp = `${path}.${suffix}.tmp`;
    try {
      writeFileSync(temp, JSON.stringify(next, null, 1), 'utf8');
      renameSync(temp, path);
    } catch {
      // a read-only or missing target must not break the route
      try {
        unlinkSync(temp);
      } catch {
        /* temp never existed, or already renamed */
      }
    }
  }
}

/** DeepSeek's official account balance; the only number that is not per-channel. */
let deepseekCache = null;
let deepseekAt = 0;
async function deepseekBalance() {
  if (deepseekCache && Date.now() - deepseekAt < BALANCE_TTL_MS) return deepseekCache;
  const content = text(CREDENTIALS);
  const match = content?.match(/^\s*DEEPSEEK_API_KEY\s*:\s*(.+)$/m);
  const key = match?.[1]?.trim().replace(/^['"]|['"]$/g, '');
  if (!key) return { available: false, reason: 'no-key' };
  try {
    const response = await fetch(BALANCE_URL, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10_000) });
    if (!response.ok) return { available: false, reason: `http-${response.status}` };
    const body = await response.json();
    const info = body?.balance_infos?.[0];
    deepseekCache = {
      available: body?.is_available !== false,
      currency: info?.currency ?? null,
      total: info?.total_balance != null ? Number(info.total_balance) : null,
      granted: info?.granted_balance != null ? Number(info.granted_balance) : null,
      toppedUp: info?.topped_up_balance != null ? Number(info.topped_up_balance) : null,
    };
    deepseekAt = Date.now();
    return deepseekCache;
  } catch (error) {
    return { available: false, reason: String(error?.message ?? error).slice(0, 80) };
  }
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 200_000) req.destroy();
    });
    req.on('end', () => resolve(raw));
    req.on('error', () => resolve(''));
  });
}

function send(res, status, body) {
  if (res.writableEnded || res.destroyed) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function allowLoopback(req, res, connection) {
  return allowLocal(req, res, send, connection);
}

/** Host plugin entry: mount the loopback route once a web server exists. */
export function apply(ctx) {
  ctx.inject(['webServer'], (scoped) => {
    const server = scoped.webServer;
    scoped.effect(
      () => server.register({
        kind: 'exact',
        path: ROUTE,
        handler: async (req, res) => {
          if (!allowLoopback(req, res, optionalConnection(scoped))) return;
          const method = String(req.method ?? 'GET').toUpperCase();
          if (method === 'POST') {
            const raw = await readBody(req);
            try {
              const incoming = JSON.parse(raw || '{}');
              persist({
                at: Date.now(),
                channels: incoming?.channels ?? {},
                errors: incoming?.errors ?? {},
                units: incoming?.units ?? {},
              });
              send(res, 200, { ok: true, at: snapshot.at, count: Object.keys(snapshot.channels ?? {}).length });
            } catch (error) {
              send(res, 400, { ok: false, error: String(error?.message ?? error) });
            }
            return;
          }
          const current = loadSnapshot();
          send(res, 200, {
            at: current.at ?? 0,
            channels: current.channels ?? {},
            errors: current.errors ?? {},
            units: current.units ?? {},
            deepseek: await deepseekBalance(),
            comboHeads: comboHeads(),
            providers: providers(),
            usage: usageToday(),
          });
        },
      }),
      'dsh-model-balance: route',
    );
  });
}
