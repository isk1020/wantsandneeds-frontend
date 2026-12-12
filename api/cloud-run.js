import { createHash } from 'node:crypto';

const STS = 'https://sts.googleapis.com/v1/token';
const CREDENTIALS = 'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/';
const JSON_BODY_LIMIT = 64 * 1024;
const LISTING_BODY_LIMIT = 4 * Math.ceil(2 * 1024 * 1024 / 3) + 16 * 1024;
const PHOTO_PATH = /^\/api\/listings\/[A-Za-z0-9_-]{1,100}\/photo$/;
const PATHS = {
  GET: /^(?:\/api\/(?:categories|suggestions)|\/api\/listings\/[A-Za-z0-9_-]{1,100}\/(?:similar|photo))$/,
  POST: /^(?:\/api\/(?:search|demo-price-band|listings|listings\/(?:draft|questions)|auth\/(?:login|logout|register))|\/api\/listings\/[A-Za-z0-9_-]{1,100}\/purchase)$/,
};

let cachedToken;
const noStore = { 'cache-control': 'no-store' };
const error = (status, message) => Response.json({ error: message }, { status, headers: noStore });

function config(env) {
  const cloudRun = new URL(env.CLOUD_RUN_URL);
  if (cloudRun.protocol !== 'https:' || !cloudRun.hostname.endsWith('.run.app') || cloudRun.port
      || cloudRun.username || cloudRun.password || cloudRun.pathname !== '/' || cloudRun.search || cloudRun.hash) {
    throw new Error('Invalid CLOUD_RUN_URL');
  }
  const provider = env.GOOGLE_WIF_PROVIDER;
  if (!/^\/\/iam\.googleapis\.com\/projects\/\d+\/locations\/global\/workloadIdentityPools\/[a-z0-9-]+\/providers\/[a-z0-9-]+$/.test(provider ?? '')) {
    throw new Error('Invalid GOOGLE_WIF_PROVIDER');
  }
  const serviceAccount = env.GOOGLE_INVOKER_SERVICE_ACCOUNT;
  if (!/^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/.test(serviceAccount ?? '')) {
    throw new Error('Invalid GOOGLE_INVOKER_SERVICE_ACCOUNT');
  }
  return { origin: cloudRun.origin, provider, serviceAccount };
}

function apiPath(request) {
  const values = new URL(request.url).searchParams.getAll('path');
  if (values.length !== 1 || values[0].length > 2500 || /[#\u0000-\u0020\u007f]/.test(values[0])) return null;
  const target = values[0];
  if (!PATHS[request.method]?.test(target.split('?')[0])) return null;
  return target;
}

async function jsonPost(fetcher, url, data, bearer) {
  const headers = { 'content-type': 'application/json' };
  if (bearer) headers.authorization = 'Bearer ' + bearer;
  const response = await fetcher(url, {
    method: 'POST', headers, body: JSON.stringify(data), redirect: 'error', signal: AbortSignal.timeout(5500),
  });
  if (!response.ok) throw new Error('Google token endpoint failed');
  return response.json();
}

async function cloudIdToken(fetcher, { origin, provider, serviceAccount }, subjectToken) {
  const cacheKey = createHash('sha256').update(JSON.stringify([origin, provider, serviceAccount, subjectToken])).digest('hex');
  if (cachedToken?.key === cacheKey && cachedToken.expiresAt > Date.now()) return cachedToken.token;

  const exchange = await jsonPost(fetcher, STS, {
    audience: provider,
    grantType: 'urn:ietf:params:oauth:grant-type:token-exchange',
    requestedTokenType: 'urn:ietf:params:oauth:token-type:access_token',
    scope: 'https://www.googleapis.com/auth/cloud-platform',
    subjectTokenType: 'urn:ietf:params:oauth:token-type:jwt',
    subjectToken,
  });
  if (typeof exchange.access_token !== 'string' || !exchange.access_token) throw new Error('Missing STS access token');

  const credentials = await jsonPost(
    fetcher, CREDENTIALS + encodeURIComponent(serviceAccount) + ':generateIdToken',
    { audience: origin, includeEmail: true }, exchange.access_token,
  );
  if (typeof credentials.token !== 'string' || !credentials.token) throw new Error('Missing Cloud Run ID token');
  const claims = JSON.parse(Buffer.from(credentials.token.split('.')[1], 'base64url').toString('utf8'));
  if (claims.aud !== origin || !Number.isFinite(claims.exp) || claims.exp * 1000 <= Date.now()) {
    throw new Error('Invalid Cloud Run ID token claims');
  }

  cachedToken = {
    key: cacheKey, token: credentials.token,
    expiresAt: Math.min(Date.now() + 5 * 60_000, claims.exp * 1000 - 60_000),
  };
  return credentials.token;
}

export async function handleCloudRun(request, { env = process.env, fetcher = fetch } = {}) {
  if (!Object.hasOwn(PATHS, request.method)) return error(405, 'このリクエスト方法には対応していません。');
  const target = apiPath(request);
  if (!target) return error(404, '指定されたAPIは利用できません。');

  let body;
  const route = target.split('?')[0];
  const bodyLimit = route === '/api/listings' ? LISTING_BODY_LIMIT : JSON_BODY_LIMIT;
  if (request.method === 'POST') {
    const mediaType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (mediaType !== 'application/json') return error(415, 'JSONでリクエストしてください。');
    if (Number(request.headers.get('content-length')) > bodyLimit) return error(413, 'リクエストが大きすぎます。');
    try {
      body = await request.arrayBuffer();
    } catch {
      return error(400, 'リクエストを読み取れませんでした。');
    }
    if (body.byteLength > bodyLimit) return error(413, 'リクエストが大きすぎます。');
  }

  const oidc = request.headers.get('x-vercel-oidc-token');
  if (!oidc) return error(503, 'Vercelの接続認証が利用できません。');
  let settings, idToken;
  try {
    settings = config(env);
    idToken = await cloudIdToken(fetcher, settings, oidc);
  } catch {
    return error(503, 'Cloud Runの接続認証に失敗しました。');
  }

  try {
    const photo = request.method === 'GET' && PHOTO_PATH.test(route);
    const headers = {
      accept: photo ? 'image/jpeg, application/json' : 'application/json',
      'x-serverless-authorization': 'Bearer ' + idToken,
    };
    if (body) headers['content-type'] = 'application/json';
    const appToken = request.headers.get('authorization');
    if (appToken) headers.authorization = appToken;

    const upstream = await fetcher(settings.origin + target, {
      method: request.method, headers, body, redirect: 'error', signal: AbortSignal.timeout(25_000),
    });
    if (upstream.status === 204) return new Response(null, { status: 204, headers: noStore });
    const mediaType = upstream.headers.get('content-type');
    if (photo && upstream.ok && mediaType === 'image/jpeg') {
      return new Response(upstream.body, {
        headers: { ...noStore, 'content-type': mediaType, 'x-content-type-options': 'nosniff' },
      });
    }
    if (!mediaType || !/^application\/(?:json|[\w.+-]+\+json)(?:\s*;|$)/i.test(mediaType)) {
      await upstream.body?.cancel();
      return error(502, 'Cloud RunからアプリAPIの応答を受け取れませんでした。');
    }
    return new Response(upstream.body, {
      status: upstream.status, headers: { ...noStore, 'content-type': mediaType },
    });
  } catch {
    return error(502, 'Cloud Runへの接続に失敗しました。');
  }
}

export function GET(request) {
  return handleCloudRun(request);
}
export function POST(request) {
  return handleCloudRun(request);
}
