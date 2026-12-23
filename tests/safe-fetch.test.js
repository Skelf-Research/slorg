import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  isBlockedAddress,
  parsePublicHttpUrl,
  makeSafeLookup,
  safeFetchText,
  UnsafeUrlError,
} from '../src/lib/safe-fetch.js';

test('non-public addresses are blocked', () => {
  for (const ip of [
    '127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254',
    '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', '::', 'fe80::1', 'fd00::1',
    '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:169.254.169.254', '64:ff9b::a9fe:a9fe',
  ]) {
    assert.equal(isBlockedAddress(ip), true, ip);
  }
  for (const ip of ['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111']) {
    assert.equal(isBlockedAddress(ip), false, ip);
  }
});

test('only http and https URLs without credentials are accepted', () => {
  assert.throws(() => parsePublicHttpUrl('file:///etc/passwd'), UnsafeUrlError);
  assert.throws(() => parsePublicHttpUrl('ftp://example.com/'), UnsafeUrlError);
  assert.throws(() => parsePublicHttpUrl('http://user:pw@example.com/'), UnsafeUrlError);
  assert.throws(() => parsePublicHttpUrl('http://127.0.0.1/'), UnsafeUrlError);
  assert.throws(() => parsePublicHttpUrl('http://[::1]/'), UnsafeUrlError);
  assert.throws(() => parsePublicHttpUrl('http://169.254.169.254/latest/'), UnsafeUrlError);
  assert.throws(() => parsePublicHttpUrl('not a url'), UnsafeUrlError);
  assert.equal(parsePublicHttpUrl('https://example.com/a').hostname, 'example.com');
});

test('hostnames that resolve to private addresses are refused', async () => {
  const fakeResolver = (host, opts, cb) => cb(null, [{ address: '10.0.0.5', family: 4 }]);
  const lookup = makeSafeLookup(fakeResolver);
  await assert.rejects(
    () => new Promise((resolve, reject) => lookup('internal.example', {}, (err, addr) => (err ? reject(err) : resolve(addr)))),
    UnsafeUrlError
  );
  await assert.rejects(() => safeFetchText('http://internal.example/', { lookup }), UnsafeUrlError);
});

test('a local server is not reachable through a hostname', async () => {
  const server = http.createServer((req, res) => res.end('secret'));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  try {
    await assert.rejects(() => safeFetchText(`http://localhost:${port}/`), UnsafeUrlError);
    await assert.rejects(() => safeFetchText(`http://127.0.0.1:${port}/`), UnsafeUrlError);
  } finally {
    server.close();
  }
});

test('size cap and redirects to private hosts are enforced', async () => {
  const server = http.createServer((req, res) => {
    if (req.url === '/big') return res.end('x'.repeat(5000));
    if (req.url === '/redirect') {
      res.writeHead(302, { Location: 'http://127.0.0.1/' });
      return res.end();
    }
    res.end('ok');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  // Pretend "public.test" is a public host that maps to the test server.
  const lookup = (host, opts, cb) => {
    if (typeof opts === 'function') cb = opts;
    if (opts && opts.all) return cb(null, [{ address: '127.0.0.1', family: 4 }]);
    return cb(null, '127.0.0.1', 4);
  };
  try {
    assert.equal(await safeFetchText(`http://public.test:${port}/`, { lookup }), 'ok');
    await assert.rejects(() => safeFetchText(`http://public.test:${port}/big`, { lookup, maxBytes: 1000 }), /too large/);
    await assert.rejects(() => safeFetchText(`http://public.test:${port}/redirect`, { lookup }), UnsafeUrlError);
  } finally {
    server.close();
  }
});
