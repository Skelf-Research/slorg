import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, MAX_RESULTS_CAP } from '../src/lib/server.js';
import { isRequestAllowed } from '../src/lib/access.js';

function fakeSearcher() {
  const calls = [];
  return {
    calls,
    async search(query, options) {
      calls.push({ query, options });
      return { answer: 'a', results: [] };
    },
  };
}

async function withApp(options, fn) {
  const { app, token } = createApp('sk-test', options);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(base, token);
  } finally {
    server.close();
  }
}

const post = (base, body, headers = {}) =>
  fetch(`${base}/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

test('/search requires the bearer token', async () => {
  const searcher = fakeSearcher();
  await withApp({ searcher, token: 'secret-token' }, async (base) => {
    assert.equal((await post(base, { query: 'q' })).status, 401);
    assert.equal((await post(base, { query: 'q' }, { Authorization: 'Bearer wrong' })).status, 401);
    assert.equal((await post(base, { query: 'q' }, { Authorization: 'Bearer secret-token' })).status, 200);
    assert.equal(searcher.calls.length, 1);
  });
});

test('a token is generated when none is configured', async () => {
  delete process.env.LORG_SERVER_TOKEN;
  await withApp({ searcher: fakeSearcher() }, async (base, token) => {
    assert.ok(token && token.length >= 32);
    assert.equal((await post(base, { query: 'q' })).status, 401);
    assert.equal((await post(base, { query: 'q' }, { Authorization: `Bearer ${token}` })).status, 200);
  });
});

test('auth can be disabled explicitly', async () => {
  await withApp({ searcher: fakeSearcher(), auth: false }, async (base) => {
    assert.equal((await post(base, { query: 'q' })).status, 200);
  });
});

test('maxResults is capped', async () => {
  const searcher = fakeSearcher();
  await withApp({ searcher, auth: false }, async (base) => {
    await post(base, { query: 'q', maxResults: 1000 });
    assert.equal(searcher.calls[0].options.maxResults, MAX_RESULTS_CAP);
  });
});

test('CORS headers only for allowlisted origins', async () => {
  await withApp({ searcher: fakeSearcher(), auth: false, corsOrigins: 'https://app.example' }, async (base) => {
    const ok = await fetch(`${base}/health`, { headers: { Origin: 'https://app.example' } });
    assert.equal(ok.headers.get('access-control-allow-origin'), 'https://app.example');
    const other = await fetch(`${base}/health`, { headers: { Origin: 'https://evil.example' } });
    assert.equal(other.headers.get('access-control-allow-origin'), null);
  });
  await withApp({ searcher: fakeSearcher(), auth: false }, async (base) => {
    const res = await fetch(`${base}/health`, { headers: { Origin: 'https://app.example' } });
    assert.equal(res.headers.get('access-control-allow-origin'), null);
  });
});

test('web API routes accept same-origin or token requests only', () => {
  const selfOrigin = 'https://lorg.example';
  const h = (o) => new Headers(o);
  assert.equal(isRequestAllowed({ headers: h({ origin: selfOrigin }), selfOrigin }), true);
  assert.equal(isRequestAllowed({ headers: h({ 'sec-fetch-site': 'same-origin' }), selfOrigin }), true);
  assert.equal(isRequestAllowed({ headers: h({ origin: 'https://other.example' }), selfOrigin }), false);
  assert.equal(isRequestAllowed({ headers: h({}), selfOrigin }), false);
  assert.equal(isRequestAllowed({ headers: h({ authorization: 'Bearer t0k' }), selfOrigin, token: 't0k' }), true);
  assert.equal(isRequestAllowed({ headers: h({ authorization: 'Bearer nope' }), selfOrigin, token: 't0k' }), false);
});
