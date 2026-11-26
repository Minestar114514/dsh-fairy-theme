// Contract test for the shared host guard.
//
// The guard is the one security boundary every dsh-fairy loopback route now shares, so it
// gets its own regression test: the two holes it closes (fail-open on a missing socket
// address, and no Host validation) must not come back.
import assert from 'node:assert/strict';
import { allowLocal, guardStream, rejectionReason } from '../packages/dsh-fairy/host/guard.js';

const request = (remoteAddress, host) => ({
  socket: remoteAddress === undefined ? {} : { remoteAddress },
  headers: host === undefined ? {} : { host },
});

// ── accepted: genuine loopback, every spelling Node produces ──────────────────
for (const address of ['127.0.0.1', '::1', '::ffff:127.0.0.1', '::ffff:127.0.0.53']) {
  for (const host of ['127.0.0.1', '127.0.0.1:43120', 'localhost', 'localhost:43120', '[::1]', '[::1]:43120']) {
    assert.equal(rejectionReason(request(address, host)), undefined, `should allow ${address} with Host ${host}`);
  }
}

// ── rejected: the socket is not loopback ─────────────────────────────────────
for (const address of ['192.168.1.10', '10.0.0.5', '::ffff:192.168.1.10', '8.8.8.8', 'fe80::1']) {
  assert.equal(rejectionReason(request(address, '127.0.0.1')), 'loopback-only', `should refuse remote ${address}`);
}

// ── rejected: fail closed when the socket reports nothing ────────────────────
// The old implementation returned true here, admitting any request on a transport that
// does not populate remoteAddress.
for (const address of [undefined, '', null]) {
  assert.equal(rejectionReason(request(address, '127.0.0.1')), 'loopback-only', 'a missing remote address must fail closed');
}

// ── rejected: Host is absent, foreign, or malformed ─────────────────────────
assert.equal(rejectionReason(request('127.0.0.1', undefined)), 'host-missing');
assert.equal(rejectionReason(request('127.0.0.1', '')), 'host-missing');
assert.equal(rejectionReason(request('127.0.0.1', '   ')), 'host-missing');

// A DNS-rebinding page keeps its own Host while the socket legitimately reads 127.0.0.1:
// this is exactly the case the remoteAddress check alone could not catch.
for (const host of [
  'evil.example.com',
  'evil.example.com:43120',
  'attacker.test',
  '127.0.0.1.evil.example.com',
  'localhost.evil.example.com',
  '0.0.0.0',
  '0.0.0.0:43120',
  '[::]',
]) {
  assert.equal(rejectionReason(request('127.0.0.1', host)), 'host-not-loopback', `should refuse Host ${host}`);
}

// Malformed Host values are a distinct reason from a missing one: both are refused, but
// the log should say which happened. `a[::1]` parses as hostname `a[` with a port, i.e.
// a syntactically bad name, so it stays in the not-loopback bucket.
for (const host of ['127.0.0.1@evil.example.com', 'user@127.0.0.1', '[::1']) {
  assert.equal(rejectionReason(request('127.0.0.1', host)), 'host-invalid', `should refuse malformed Host ${host}`);
}
assert.equal(rejectionReason(request('127.0.0.1', 'a[::1]')), 'host-not-loopback');

// ── allowLocal answers 403 with the reason and reports refusal ──────────────
const responses = [];
const sendJson = (res, status, body) => responses.push({ status, body });
assert.equal(allowLocal(request('192.168.1.10', '127.0.0.1'), {}, sendJson), false);
assert.deepEqual(responses.pop(), { status: 403, body: { ok: false, error: 'loopback-only' } });

assert.equal(allowLocal(request('127.0.0.1', 'evil.example.com'), {}, sendJson), false);
assert.deepEqual(responses.pop(), { status: 403, body: { ok: false, error: 'host-not-loopback' } });

assert.equal(allowLocal(request('127.0.0.1', '127.0.0.1:43120'), {}, sendJson), true);
assert.equal(responses.length, 0, 'an allowed request must not write a response');

// ── guardStream keeps a read error from crashing the host ───────────────────
{
  const { EventEmitter } = await import('node:events');
  const stream = new EventEmitter();
  stream.destroyed = false;
  stream.destroy = () => { stream.destroyed = true; };
  const res = new EventEmitter();
  let destroyed = false;
  res.destroy = () => { destroyed = true; };

  assert.equal(guardStream(stream, res), stream, 'guardStream must return the stream for chaining');

  // A vanished file used to be an unhandled 'error' event: process-fatal on the host.
  assert.doesNotThrow(() => stream.emit('error', new Error('ENOENT')));
  assert.equal(destroyed, true, 'a stream error must destroy the response');

  // A client seeking away closes the response; the file handle must be released.
  const stream2 = new EventEmitter();
  stream2.destroyed = false;
  stream2.destroy = () => { stream2.destroyed = true; };
  const res2 = new EventEmitter();
  res2.destroy = () => {};
  guardStream(stream2, res2);
  res2.emit('close');
  assert.equal(stream2.destroyed, true, 'closing the response must destroy the stream');
}

console.log(JSON.stringify({ ok: true, suite: 'guard', assertions: 'passed' }, null, 2));
