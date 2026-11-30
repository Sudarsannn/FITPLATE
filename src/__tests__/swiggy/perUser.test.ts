import { beforeAll, describe, expect, it, jest } from '@jest/globals';


import { __setKeysForTest, hashId } from '../../../server/ai/guard';
import { handleSwiggy } from '../../../server/swiggy/worker';

// The MCP SDK is only needed for live Swiggy calls; these tests never reach it.
jest.mock('@modelcontextprotocol/sdk/client/auth.js', () => ({ UnauthorizedError: class extends Error {} }), { virtual: true });
jest.mock('@modelcontextprotocol/sdk/client/index.js', () => ({ Client: class {} }), { virtual: true });
jest.mock('@modelcontextprotocol/sdk/client/streamableHttp.js', () => ({ StreamableHTTPClientTransport: class {} }), { virtual: true });
jest.mock('@modelcontextprotocol/sdk/validation/cfworker', () => ({ CfWorkerJsonSchemaValidator: class {} }), { virtual: true });

let pair: CryptoKeyPair;
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
async function mint(sub: string) {
  const head = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' });
  const now = Math.floor(Date.now() / 1000);
  const body = b64({ aud: 'fp', iss: 'https://securetoken.google.com/fp', sub, iat: now, exp: now + 3600 });
  const sig = Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(`${head}.${body}`))).toString('base64url');
  return `${head}.${body}.${sig}`;
}
beforeAll(async () => {
  pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  __setKeysForTest([{ ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1', alg: 'RS256' }]);
});

function fakeKv() {
  const m = new Map<string, string>();
  return {
    m,
    get: async (k: string, t?: string) => (m.has(k) ? (t === 'json' ? JSON.parse(m.get(k)!) : m.get(k)) : null),
    put: async (k: string, v: string) => void m.set(k, v),
    delete: async (k: string) => void m.delete(k),
  };
}
const call = (kv: ReturnType<typeof fakeKv>, path: string, token: string | null, method = 'GET', extra: Record<string, unknown> = {}) =>
  handleSwiggy(new Request(`https://x.test${path}`, { method, headers: { 'x-fitplate-key': 'app', ...(token ? { authorization: `Bearer ${token}` } : {}) } }), { SWIGGY: kv, FITPLATE_ACCESS_KEY: 'app', FIREBASE_PROJECT_ID: 'fp', ...extra } as any);

describe('Swiggy logins are per user', () => {
  it('refuses a missing or bad ID token', async () => {
    const kv = fakeKv();
    expect((await call(kv, '/api/swiggy/im/status', null))!.status).toBe(401);
    expect((await call(kv, '/api/swiggy/im/status', 'a.b.c'))!.status).toBe(401);
  });
  it('answers 503 when FIREBASE_PROJECT_ID is not set', async () => {
    expect((await call(fakeKv(), '/api/swiggy/im/status', await mint('u1'), 'GET', { FIREBASE_PROJECT_ID: '' }))!.status).toBe(503);
  });
  it('keeps two users separate and logout only touches the caller', async () => {
    const kv = fakeKv();
    const a = await mint('user-a');
    const b = await mint('user-b');
    // Seed a login for user A only, by connecting through the same key scheme the Worker uses.
    await call(kv, '/api/swiggy/im/logout', a, 'POST'); // creates nothing, but must not throw
    const seed = async (token: string) => {
      const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
      kv.m.set(`swiggy:${await hashId(payload.sub)}:im:auth`, JSON.stringify({ tokens: { access_token: 't' } }));
    };
    await seed(a);
    expect(await (await call(kv, '/api/swiggy/im/status', a))!.json()).toEqual({ connected: true });
    expect(await (await call(kv, '/api/swiggy/im/status', b))!.json()).toEqual({ connected: false });
    await seed(b);
    await call(kv, '/api/swiggy/im/logout', b, 'POST');
    expect(await (await call(kv, '/api/swiggy/im/status', b))!.json()).toEqual({ connected: false });
    expect(await (await call(kv, '/api/swiggy/im/status', a))!.json()).toEqual({ connected: true });
  });
});
