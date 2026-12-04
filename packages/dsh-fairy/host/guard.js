/**
 * Shared request guard for every dsh-fairy loopback route.
 *
 * Before this module each of the five host halves carried its own copy of the same
 * `allowLoopback`, and all five had the same two holes:
 *
 *   1. **fail-open.** `if (!address || ...) return true` admitted a request whose socket
 *      reported no `remoteAddress`, which a special transport or upgrade path can
 *      produce.
 *   2. **no Host check.** DSH's webserver dispatches on `new URL(req.url).pathname`
 *      only (dsh-host-webserver/lib/index.js:381) — it never validates `Host`. A page on
 *      `evil.example.com` whose DNS rebinds to 127.0.0.1 keeps the `Host: evil.example.com`
 *      header, so `remoteAddress` is genuinely 127.0.0.1 and a loopback-only check admits
 *      it. On DSH Desktop the renderer-token gate in `lib/webserver.js` already blocks
 *      ordinary browsers, but that gate is absent in compatibility mode
 *      (`ordinaryBrowserEnabled`) and is not part of the host-webserver contract this
 *      plugin is written against.
 *
 * So: remote address must be a loopback literal (no missing address), and `Host` must
 * name a loopback host with no unexpected userinfo. Port is free — DSH Desktop retries
 * on 43120+ and LAN TLS fronts a different port.
 *
 * This is defence in depth, not a substitute for the renderer gate: it makes the routes
 * safe *on their own*, which is what a published plugin needs.
 *
 * @module dsh-fairy/host/guard
 */

/** Loopback literals, including the IPv4-mapped IPv6 forms Node reports. */
const LOOPBACK_ADDRESSES = new Set([
  '127.0.0.1',
  '::1',
  '::ffff:127.0.0.1',
]);

/** `Host` values that name this machine. Compared without the port. */
const LOOPBACK_HOSTNAMES = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

/** IPv4-mapped IPv6 loopback expressed in the compressed hex form Node may use. */
const IPV4_MAPPED_PREFIX = /^::ffff:127\./i;

const isLoopbackAddress = (address) => (
  typeof address === 'string'
  && (LOOPBACK_ADDRESSES.has(address) || IPV4_MAPPED_PREFIX.test(address))
);

/**
 * Split a `Host` header into its hostname, dropping the port.
 *
 * @param raw - the raw `host` header value.
 * @returns the hostname, `''` when the header is absent/empty, or `undefined` when it is
 *   malformed (embedded userinfo, unbalanced IPv6 brackets).
 */
function hostnameOf(raw) {
  if (typeof raw !== 'string') return '';
  const value = raw.trim();
  if (value.length === 0) return '';
  // `user@host` has no business here and is a common Host-parsing confusion vector.
  if (value.includes('@')) return undefined;
  if (value.startsWith('[')) {
    const close = value.indexOf(']');
    if (close < 0) return undefined;
    return value.slice(0, close + 1);
  }
  const colon = value.indexOf(':');
  return colon < 0 ? value : value.slice(0, colon);
}

/**
 * Decide whether a request may reach a loopback-only plugin route.
 *
 * @param req - the node:http request.
 * @returns `undefined` when the request is allowed, otherwise a short reason code.
 */
export function rejectionReason(req) {
  const address = req?.socket?.remoteAddress;
  // Fail closed: an unknown address is not proven to be local.
  if (!isLoopbackAddress(address)) return 'loopback-only';
  const hostname = hostnameOf(req?.headers?.host);
  // HTTP/1.1 always sends Host; a missing one is a malformed or crafted request.
  if (hostname === '') return 'host-missing';
  if (hostname === undefined) return 'host-invalid';
  if (!LOOPBACK_HOSTNAMES.has(hostname.toLowerCase())) return 'host-not-loopback';
  return undefined;
}

/**
 * Ask the host's own admission fence, when this composition mounts a `connection` service.
 *
 * The structural check above is a replica of the kernel's fence. Where the real service is
 * published, use the real decision instead of a replica that can drift from it: it also
 * refuses cross-site `Sec-Fetch-Site`, a mismatched `Origin`, and — unlike the replica — a
 * caller that presents no browser-auth cookie at all.
 *
 * Two deliberate exceptions keep this from breaking working traffic:
 *
 *   1. No service mounted. Older compositions have no `connection`; the replica stands alone.
 *   2. A Desktop renderer is on the other end. `DesktopWebServer.permits()` already validated
 *      this generation's 32-byte renderer token before this handler was reached, and the
 *      Desktop relay forwards neither the auth cookie nor the browser markers. Asking the
 *      browser fence again there would answer 401 to the app's own window.
 *
 * @param req - the node:http request.
 * @param connection - the host `connection` service, or `undefined` when the composition has none.
 * @returns `undefined` when the request is allowed, otherwise the HTTP status to answer with.
 */
export function connectionRejection(req, connection) {
  if (connection === undefined || connection === null) return undefined;
  if (req?.headers?.['x-dsh-desktop-renderer'] !== undefined) return undefined;
  try {
    // Modern hosts publish `admit` (an `{rejection}` envelope); hosts before dsh 0.1.7 only
    // carry `requestRejection` (a bare status). Reading the wrong one reads as "admitted".
    if (typeof connection.admit === 'function') {
      const admission = connection.admit(req);
      const status = admission && typeof admission === 'object' ? admission.rejection : undefined;
      return status === undefined ? undefined : status;
    }
    if (typeof connection.requestRejection === 'function') {
      const status = connection.requestRejection(req);
      return status === undefined ? undefined : status;
    }
    return undefined;
  } catch {
    // A mounted Host service that throws must never be read as "admitted".
    return 503;
  }
}

/**
 * Read the host's optional `connection` service from a Cordis context.
 *
 * `connection` is optional by design: compositions without it still get the structural
 * fence. Cordis exposes services through `ctx.get(name)`, which resolves the name to a
 * plugin runtime and returns `undefined` when nothing is registered under it — so this is
 * a plain lookup, not an injection, and it never fails the plugin to load.
 *
 * @param ctx - any Cordis context carrying the same service table.
 * @returns the service, or `undefined` when the composition does not mount one.
 */
export function optionalConnection(ctx) {
  if (ctx === undefined || ctx === null) return undefined;
  if (typeof ctx.get !== 'function') return undefined;
  try {
    return ctx.get('connection');
  } catch {
    // A name that resolves to a non-service throws; treat it as absent rather than fatal.
    return undefined;
  }
}

/**
 * Apply {@link rejectionReason} and, when available, the host's own admission fence.
 *
 * @param req - the node:http request.
 * @param res - the node:http response.
 * @param sendJson - the caller's JSON responder, used so each route keeps its shape.
 * @param connection - optional host `connection` service for the second fence.
 * @returns true when the caller may continue handling the request.
 */
export function allowLocal(req, res, sendJson, connection) {
  const reason = rejectionReason(req);
  if (reason !== undefined) {
    sendJson(res, 403, { ok: false, error: reason });
    return false;
  }
  const status = connectionRejection(req, connection);
  if (status !== undefined) {
    sendJson(res, status, { ok: false, error: 'connection-rejected' });
    return false;
  }
  return true;
}

/**
 * Finish a response whose Readable stream failed after headers were sent.
 *
 * `createReadStream(...).pipe(res)` with no `error` listener took the whole host process
 * down when the file vanished between `stat` and the first read, or when Windows held a
 * share lock on it. Every stream this plugin pipes must call this.
 *
 * @param stream - the Readable being piped.
 * @param res - the response it is being piped into.
 */
export function guardStream(stream, res) {
  stream.on('error', () => {
    // Headers are already out on a 206/200; the only honest signal left is a broken
    // connection. Destroying is safe and idempotent.
    try {
      res.destroy();
    } catch {
      /* already gone */
    }
  });
  // A client that seeks away aborts mid-body; release the file handle promptly.
  res.on('close', () => {
    if (!stream.destroyed) stream.destroy();
  });
  return stream;
}
