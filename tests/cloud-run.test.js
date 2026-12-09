import assert from 'node:assert/strict';
import test from 'node:test';
import { handleCloudRun } from '../api/cloud-run.js';

const env = {
  CLOUD_RUN_URL: 'https://wantsandneeds-api-906131238829.asia-northeast1.run.app',
  GOOGLE_WIF_PROVIDER: '//iam.googleapis.com/projects/906131238829/locations/global/workloadIdentityPools/wan-vercel/providers/vercel-oidc',
  GOOGLE_INVOKER_SERVICE_ACCOUNT: 'wan-vercel-invoker@example-project.iam.gserviceaccount.com',
};

function request(path, { method = 'GET', headers = {}, body } = {}) {
  return new Request('https://frontend.example.test/api/cloud-run?path=' + encodeURIComponent(path), {
    method, headers, body,
  });
}

function identityStub(handler, { audience = env.CLOUD_RUN_URL } = {}) {
  const calls = [];
  const token = 'mock.' + Buffer.from(JSON.stringify({ aud: audience, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.mock';
  async function fetcher(url, options) {
    calls.push({ url, options });
    if (url === 'https://sts.googleapis.com/v1/token') return Response.json({ access_token: 'test-sts-access' });
    if (url.startsWith('https://iamcredentials.googleapis.com/')) return Response.json({ token });
    return handler(url, options);
  }
  return { calls, token, fetcher };
}

test('product query traverses both token exchanges and preserves its query', async () => {
  const path = '/api/suggestions?query=' + encodeURIComponent('エレキベース');
  const { calls, token, fetcher } = identityStub(() => Response.json({ category: 'エレキベース' }));
  const response = await handleCloudRun(request(path, { headers: { 'x-vercel-oidc-token': 'query-oidc' } }), { env, fetcher });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).category, 'エレキベース');
  assert.equal(calls.length, 3);
  const [sts, iam, upstream] = calls;
  assert.equal(sts.options.headers.authorization, undefined);
  assert.equal(JSON.parse(sts.options.body).audience, env.GOOGLE_WIF_PROVIDER);
  assert.equal(JSON.parse(sts.options.body).subjectToken, 'query-oidc');
  assert.equal(iam.options.headers.authorization, 'Bearer test-sts-access');
  assert.equal(JSON.parse(iam.options.body).audience, env.CLOUD_RUN_URL);
  assert.equal(iam.url.split('/').at(-1), encodeURIComponent(env.GOOGLE_INVOKER_SERVICE_ACCOUNT) + ':generateIdToken');
  assert.equal(upstream.url, env.CLOUD_RUN_URL + path);
  assert.equal(upstream.options.headers['x-serverless-authorization'], 'Bearer ' + token);
  assert.equal(upstream.options.headers.authorization, undefined);
});

test('POST forwards application Authorization verbatim and overrides inbound identity headers', async () => {
  const body = JSON.stringify({ title: 'テスト' });
  const { calls, token, fetcher } = identityStub(() => Response.json({ error: 'ログインしてください。' }, {
    status: 401, headers: { 'set-cookie': 'do-not-copy=1' },
  }));
  const response = await handleCloudRun(request('/api/listings', {
    method: 'POST', body, headers: {
      'content-type': 'application/json', authorization: 'Bearer app-session',
      'x-serverless-authorization': 'Bearer spoof', 'x-vercel-oidc-token': 'post-oidc',
      cookie: 'secret=1', 'x-vercel-protection-bypass': 'do-not-forward',
    },
  }), { env, fetcher });
  const { options } = calls.at(-1);
  assert.deepEqual(options.headers, {
    accept: 'application/json', 'content-type': 'application/json',
    'x-serverless-authorization': 'Bearer ' + token, authorization: 'Bearer app-session',
  });
  assert.equal(Buffer.from(options.body).toString(), body);
  assert.equal(options.redirect, 'error');
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('set-cookie'), null);
  assert.deepEqual(await response.json(), { error: 'ログインしてください。' });
});

test('204 stays empty and reuse is limited to the same Vercel OIDC input', async () => {
  const { calls, fetcher } = identityStub(() => new Response(null, { status: 204 }));
  const make = (oidc) => request('/api/auth/logout', {
    method: 'POST', body: '{}', headers: { 'content-type': 'application/json', 'x-vercel-oidc-token': oidc },
  });
  const first = await handleCloudRun(make('repeat-oidc'), { env, fetcher });
  assert.equal(first.status, 204);
  assert.equal(await first.text(), '');
  await handleCloudRun(make('repeat-oidc'), { env, fetcher });
  assert.equal(calls.length, 4);
  await handleCloudRun(make('different-oidc'), { env, fetcher });
  assert.equal(calls.length, 7);
});

test('network is unused for unapproved paths, methods, input and missing OIDC', async () => {
  const fetcher = () => assert.fail('unexpected network call');
  for (const path of [
    'https://example.org/api/categories', '//example.org/api/categories',
    '/healthz', '/docs', '/api/../api/categories', '/api/listings/%2e%2e/similar',
  ]) {
    assert.equal((await handleCloudRun(request(path), { env, fetcher })).status, 404);
  }
  const duplicate = new Request('https://frontend.example.test/api/cloud-run?path=/api/categories&path=/api/suggestions');
  assert.equal((await handleCloudRun(duplicate, { env, fetcher })).status, 404);
  assert.equal((await handleCloudRun(request('/api/categories', { method: 'PUT' }), { env, fetcher })).status, 405);
  assert.equal((await handleCloudRun(request('/api/categories'), { env, fetcher })).status, 503);
  assert.equal((await handleCloudRun(request('/api/search', { method: 'POST', body: '{}' }), { env, fetcher })).status, 415);
  const oversized = request('/api/search', {
    method: 'POST', body: 'a'.repeat(65537), headers: { 'content-type': 'application/json' },
  });
  assert.equal((await handleCloudRun(oversized, { env, fetcher })).status, 413);
});

test('rejects a non-Cloud Run origin or a Google ID token for a different audience', async () => {
  const req = request('/api/categories', { headers: { 'x-vercel-oidc-token': 'invalid-audience-oidc' } });
  const { calls, fetcher } = identityStub(() => assert.fail('unexpected upstream call'), { audience: 'https://other.run.app' });
  assert.equal((await handleCloudRun(req, { env: { ...env, CLOUD_RUN_URL: 'https://example.org' }, fetcher })).status, 503);
  assert.equal(calls.length, 0);
  assert.equal((await handleCloudRun(req, { env, fetcher })).status, 503);
  assert.equal(calls.length, 2);
});

test('sanitizes Google failures and non-JSON Cloud Run ingress failures', async () => {
  const failed = await handleCloudRun(request('/api/categories', { headers: { 'x-vercel-oidc-token': 'failed-sts' } }), {
    env, fetcher: () => new Response('private error detail', { status: 400 }),
  });
  assert.equal(failed.status, 503);
  assert.doesNotMatch(await failed.text(), /private error detail/);
  const { fetcher } = identityStub(() => new Response('<html>Forbidden</html>', {
    status: 403, headers: { 'content-type': 'text/html' },
  }));
  const rejected = await handleCloudRun(request('/api/categories', { headers: { 'x-vercel-oidc-token': 'platform-403' } }), { env, fetcher });
  assert.equal(rejected.status, 502);
  assert.doesNotMatch(await rejected.text(), /Forbidden/);
});

test('only the listing route accepts larger JSON and only the photo route relays JPEG', async () => {
  const headers = { 'x-vercel-oidc-token': 'photo-oidc', 'content-type': 'application/json' };
  const body = JSON.stringify({ photo: 'x'.repeat(80 * 1024) });
  const json = identityStub(() => Response.json({ ok: true }));
  const send = (path) => handleCloudRun(request(path, { method: 'POST', headers, body }), { env, fetcher: json.fetcher });
  assert.equal((await send('/api/listings')).status, 200);
  assert.equal((await send('/api/listings/questions')).status, 413);
  const jpeg = identityStub(() => new Response(new Uint8Array([255, 216, 255]), {
    headers: { 'content-type': 'image/jpeg' },
  }));
  const get = (path) => handleCloudRun(request(path, { headers }), { env, fetcher: jpeg.fetcher });
  const photo = await get('/api/listings/listing-example/photo');
  assert.equal(photo.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(new Uint8Array(await photo.arrayBuffer()), new Uint8Array([255, 216, 255]));
  assert.equal((await get('/api/listings/listing-example/similar')).status, 502);
});
