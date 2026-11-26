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
 * Apply {@link rejectionReason} to a request, answering 403 when it fails.
 *
 * @param req - the node:http request.
 * @param res - the node:http response.
 * @param sendJson - the caller's JSON responder, used so each route keeps its shape.
 * @returns true when the caller may continue handling the request.
 */
export function allowLocal(req, res, sendJson) {
  const reason = rejectionReason(req);
  if (reason === undefined) return true;
  sendJson(res, 403, { ok: false, error: reason });
  return false;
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
