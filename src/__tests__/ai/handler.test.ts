import { beforeAll, jest, describe, expect, it } from '@jest/globals';

import { callAi, callGemini, handleAi, slugify } from '../../../server/ai/handler';
import { __setKeysForTest } from '../../../server/ai/guard';

// A signed-in caller: tests mint a Firebase-style ID token with a throwaway RSA key.
let token = '';
let pair: CryptoKeyPair;
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
async function mint(sub: string, over: Record<string, unknown> = {}, keyPair = pair) {
  const head = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' });
  const now = Math.floor(Date.now() / 1000);
  const body = b64({ aud: 'fp', iss: 'https://securetoken.google.com/fp', sub, iat: now, exp: now + 3600, ...over });
  const sig = Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keyPair.privateKey, new TextEncoder().encode(`${head}.${body}`))).toString('base64url');
  return `${head}.${body}.${sig}`;
}
const newPair = () => crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
beforeAll(async () => {
  pair = await newPair();
  __setKeysForTest([{ ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1', alg: 'RS256' }]);
  token = await mint('user-1');
});
const postAs = (t: string, path: string, body: unknown) => new Request(`https://x.test${path}`, { method: 'POST', body: JSON.stringify(body), headers: { authorization: `Bearer ${t}` } });
const withAuth = (env: Record<string, unknown>) => ({ FIREBASE_PROJECT_ID: 'fp', ...env });

const gem = (text: string, extra: Record<string, unknown> = {}) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text }] }, ...extra }] }) });
const post = (path: string, body: unknown, auth = true) => new Request(`https://x.test${path}`, { method: 'POST', body: JSON.stringify(body), headers: auth ? { authorization: `Bearer ${token}` } : {} });

describe('AI server handler', () => {
  it('says whether it is configured, never returning secrets', async () => {
    const res = await handleAi(new Request('https://x.test/api/ai/status'), { GEMINI_API_KEY: 'secret' });
    const body = await res.json();
    expect(body).toMatchObject({ configured: true, queue: false, model: 'auto' });
    expect(JSON.stringify(body)).not.toContain('secret');
  });

  it('answers 503 not-configured without a key', async () => {
    const res = await handleAi(post('/api/ai/research', { description: 'dal', canonicalName: 'Dal' }), withAuth({}));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe('not-configured');
  });

  it('research uses Google Search grounding and returns sources', async () => {
    let sent: any;
    const fetchImpl = async (_u: string, init: any) => {
      sent = JSON.parse(init.body);
      return gem('notes', { groundingMetadata: { groundingChunks: [{ web: { uri: 'https://a.test', title: 'A' } }, { web: { uri: 'https://a.test', title: 'A' } }], webSearchQueries: ['q'] } });
    };
    const res = await handleAi(post('/api/ai/research', { description: 'dal', canonicalName: 'Dal', mode: 'new' }), withAuth({ GEMINI_API_KEY: 'k' }), fetchImpl as any);
    const body = await res.json();
    expect(sent.tools).toEqual([{ google_search: {} }]);
    expect(body.sources).toEqual([{ title: 'A', url: 'https://a.test' }]);
  });

  it('compose asks again once when the first recipe is too thin', async () => {
    const prompts: string[] = [];
    const thin = { name: 'Dish', ingredients: [{ name: 'a' }], steps: [{ title: 't', text: 'x' }] };
    const full = { name: 'Dish', ingredients: [1, 2, 3, 4].map((n) => ({ name: `i${n}` })), steps: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ title: `s${n}`, text: 'x' })) };
    const fetchImpl = async (u: string, init: any) => {
      if (u.endsWith('/models')) return { ok: false, status: 500, json: async () => ({}) };
      prompts.push(JSON.parse(init.body).contents[0].parts[0].text);
      return gem(JSON.stringify(prompts.length === 1 ? thin : full));
    };
    const res = await handleAi(post('/api/ai/compose', { description: 'dish desc', canonicalName: 'Dish', notes: 'n'.repeat(60) }), withAuth({ GEMINI_API_KEY: 'k', GEMINI_MODEL: 'm' }), fetchImpl as any);
    const body = await res.json();
    expect(body.dish.steps).toHaveLength(8);
    expect(prompts[1]).toMatch(/TOO THIN/);
  });

  it('plan drops a base dish that is not in the catalogue', async () => {
    const fetchImpl = async () => gem(JSON.stringify({ mode: 'variation', baseDishId: 'made-up', canonicalName: 'X', summary: '', changes: [], searchQueries: [] }));
    const res = await handleAi(post('/api/ai/plan', { description: 'x dish', catalog: [{ id: '001-poha', name: 'Poha' }] }), withAuth({ GEMINI_API_KEY: 'k' }), fetchImpl as any);
    expect((await res.json()).plan).toMatchObject({ mode: 'new', baseDishId: null });
  });

  const LIST = { models: ['gemini-2.5-flash', 'gemini-3-flash-preview', 'gemini-3-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-flash-image', 'gemini-2.5-pro', 'embedding-001'].map((n) => ({ name: `models/${n}`, supportedGenerationMethods: n === 'embedding-001' ? ['embedContent'] : ['generateContent'] })) };

  it('asks Google which models exist and tries stable models first, newest first, previews then lite last', async () => {
    const tried: string[] = [];
    const fetchImpl = async (u: string) => {
      if (u.includes('/models?')) return { ok: true, status: 200, json: async () => LIST } as any;
      tried.push(u.split('/models/')[1].split(':')[0]);
      return tried.length < 3 ? ({ ok: false, status: tried.length === 1 ? 404 : 429, json: async () => ({ error: { message: 'gone' } }) } as any) : gem('ok');
    };
    const r = await callGemini({ env: { GEMINI_API_KEY: 'k' }, fetchImpl, system: 's', prompt: 'p', schema: undefined, search: false });
    expect(tried).toEqual(['gemini-3-flash', 'gemini-2.5-flash', 'gemini-3-flash-preview']);
    expect(r.model).toBe('gemini-3-flash-preview');
  });

  it('reports the first real failure, with Google\'s reason', async () => {
    const fetchImpl = async (u: string) => (u.includes('/models?') ? ({ ok: true, status: 200, json: async () => LIST } as any) : ({ ok: false, status: 404, json: async () => ({ error: { message: 'model retired' } }) } as any));
    const res = await handleAi(post('/api/ai/research', { description: 'dal', canonicalName: 'Dal' }), withAuth({ GEMINI_API_KEY: 'k' }), fetchImpl as any);
    expect(res.status).toBe(502);
    expect((await res.json()).message).toMatch(/gemini-3-flash.*model retired/);
  });

  it('status can list the models the key can use', async () => {
    const fetchImpl = async () => ({ ok: true, status: 200, json: async () => LIST }) as any;
    const body = await (await handleAi(new Request('https://x.test/api/ai/status?check=1'), { GEMINI_API_KEY: 'k' }, fetchImpl as any)).json();
    expect(body.available[0]).toBe('gemini-3-flash');
    expect(body.available).not.toContain('gemini-2.5-flash-image');
  });

  it('reports quota when every model is exhausted', async () => {
    const fetchImpl = async () => ({ ok: false, status: 429, json: async () => ({}) }) as any;
    const res = await handleAi(post('/api/ai/research', { description: 'dal', canonicalName: 'Dal' }), withAuth({ GEMINI_API_KEY: 'k' }), fetchImpl);
    expect(res.status).toBe(429);
  });

  it('queue: skips quietly with no token, and writes one file per dish with a request count', async () => {
    const dish = { name: 'Paneer Lababdar', needsMoreResearch: ['x'] };
    const none = await handleAi(post('/api/ai/submit', { dish }), withAuth({ GEMINI_API_KEY: 'k' }));
    expect(await none.json()).toMatchObject({ saved: false });

    const files = new Map<string, { sha: string; content: string }>();
    const put: any[] = [];
    const fetchImpl = async (u: string, init: any = {}) => {
      const url = new URL(u);
      const p = url.pathname.replace('/repos/sudarsannn/fitplate', '');
      const json = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as any;
      if (p === '/git/ref/heads/ai-dish-queue') return json({}, 404);
      if (p === '') return json({ default_branch: 'main' });
      if (p === '/git/ref/heads/main') return json({ object: { sha: 'abc' } });
      if (p === '/git/refs') return json({}, 201);
      if (p.startsWith('/contents/')) {
        if (init.method === 'PUT') {
          const b = JSON.parse(init.body);
          put.push(b);
          files.set(p, { sha: `sha${put.length}`, content: b.content });
          return json({}, 201);
        }
        const f = files.get(p);
        return f ? json(f) : json({}, 404);
      }
      return json({}, 500);
    };
    const env = { GEMINI_API_KEY: 'k', GITHUB_TOKEN: 't' };
    const a = await (await handleAi(post('/api/ai/submit', { dish, description: 'rich gravy', mode: 'new' }), withAuth(env), fetchImpl as any)).json();
    expect(a).toMatchObject({ saved: true, slug: 'paneer-lababdar', requests: 1 });
    const b = await (await handleAi(post('/api/ai/submit', { dish, description: 'dhaba style', mode: 'new' }), withAuth(env), fetchImpl as any)).json();
    expect(b.requests).toBe(1); // the same user asking again does not raise the count
    expect(put[1].sha).toBe('sha1');
    const other = await mint('user-2');
    const c = await (await handleAi(postAs(other, '/api/ai/submit', { dish, description: 'another person', mode: 'new' }), withAuth(env), fetchImpl as any)).json();
    expect(c.requests).toBe(2);
    expect(put[1].branch).toBe('ai-dish-queue');
  });

  it('test=1 probes every usable model with and without Google Search and reports what Google says', async () => {
    const fetchImpl = async (u: string, init?: any) => {
      if (u.includes('/models?')) return { ok: true, status: 200, json: async () => LIST } as any;
      const search = JSON.parse(init.body).tools != null;
      return search ? ({ ok: false, status: 429, json: async () => ({ error: { message: 'quota: limit 0' } }) } as any) : ({ ok: true, status: 200, json: async () => ({}) } as any);
    };
    const body = await (await handleAi(new Request('https://x.test/api/ai/status?check=1&test=1'), { GEMINI_API_KEY: 'k' }, fetchImpl as any)).json();
    expect(body.probe[0]).toMatchObject({ model: 'gemini-3-flash', search: false, status: 200 });
    expect(body.probe[1]).toMatchObject({ search: true, status: 429, why: 'quota: limit 0' });
  });

  it('research falls back to the AI\'s own knowledge when web search has no free allowance', async () => {
    const searches: boolean[] = [];
    const fetchImpl = async (u: string, init?: any) => {
      if (u.includes('/models?')) return { ok: true, status: 200, json: async () => LIST } as any;
      const search = JSON.parse(init.body).tools != null;
      searches.push(search);
      return search ? ({ ok: false, status: 429, json: async () => ({ error: { message: 'quota' } }) } as any) : gem('notes from knowledge');
    };
    const res = await handleAi(post('/api/ai/research', { description: 'dal', canonicalName: 'Dal' }), withAuth({ GEMINI_API_KEY: 'k' }), fetchImpl as any);
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, grounded: false, sources: [], notes: 'notes from knowledge' });
    expect(searches.includes(true) && searches.includes(false)).toBe(true);
  });

  it('research reads real web pages through Tavily when a key is set, and cites only those', async () => {
    const prompts: string[] = [];
    const fetchImpl = async (u: string, init?: any) => {
      if (u.includes('/models?')) return { ok: true, status: 200, json: async () => LIST } as any;
      if (u.includes('tavily')) {
        const q = JSON.parse(init.body).query;
        return { ok: true, status: 200, json: async () => ({ results: [{ title: 'Site A', url: 'https://a.test/x', raw_content: `recipe for ${q}` }, { title: 'Site B', url: 'https://b.test/y', content: 'snippet' }] }) } as any;
      }
      prompts.push(JSON.parse(init.body).contents[0].parts[0].text);
      expect(JSON.parse(init.body).tools).toBeUndefined();
      return gem('notes from pages');
    };
    const res = await handleAi(post('/api/ai/research', { description: 'dal', canonicalName: 'Dal', searchQueries: ['dal recipe', 'dal nutrition'] }), withAuth({ GEMINI_API_KEY: 'k', TAVILY_API_KEY: 't' }), fetchImpl as any);
    const body = await res.json();
    expect(body).toMatchObject({ grounded: true, via: 'web-search' });
    expect(body.sources).toEqual([{ title: 'Site A', url: 'https://a.test/x' }, { title: 'Site B', url: 'https://b.test/y' }]);
    expect(prompts[0]).toContain('WEB RESULTS');
    expect(prompts[0]).toContain('recipe for dal recipe');
  });

  it('library: reads every queue file in one call and hides researched ones', async () => {
    const calls: string[] = [];
    const file = (name: string, status: string) => ({ name: `${name}.json`, object: { text: JSON.stringify({ slug: name, name, status, requests: name === 'a' ? 5 : 1, dish: { name } }) } });
    const fetchImpl = async (u: string) => {
      calls.push(u);
      return { ok: true, status: 200, json: async () => ({ data: { repository: { object: { entries: [file('b', 'pending-research'), file('a', 'pending-research'), file('c', 'researched'), { name: 'x.txt', object: { text: 'no' } }] } } } }) } as any;
    };
    const res = await handleAi(new Request('https://x.test/api/ai/library'), { GEMINI_API_KEY: 'k', GITHUB_TOKEN: 't' }, fetchImpl as any);
    const body = await res.json();
    expect(calls).toEqual(['https://api.github.com/graphql']);
    expect(body.dishes.map((d: any) => d.slug)).toEqual(['a', 'b']); // most asked for first, researched hidden
    const none = await (await handleAi(new Request('https://x.test/api/ai/library'), { GEMINI_API_KEY: 'k' })).json();
    expect(none.dishes).toEqual([]);
  });

  it('slugifies names', () => {
    expect(slugify('Paneer Lababdar (rich)!')).toBe('paneer-lababdar-rich');
  });

  describe('lock-down (review 2026-10-28 FIX 2)', () => {
    const body = { description: 'dal', canonicalName: 'Dal' };
    const env = withAuth({ GEMINI_API_KEY: 'k' });
    const never = (async () => {
      throw new Error('should not reach Google');
    }) as any;
    it('401 without a token, with a bad token, with a wrong project and with a foreign key', async () => {
      expect((await handleAi(post('/api/ai/research', body, false), env, never)).status).toBe(401);
      expect((await handleAi(postAs('abc.def.ghi', '/api/ai/research', body), env, never)).status).toBe(401);
      expect((await handleAi(postAs(await mint('u', { aud: 'other' }), '/api/ai/research', body), env, never)).status).toBe(401);
      expect((await handleAi(postAs(await mint('u', { exp: 1 }), '/api/ai/research', body), env, never)).status).toBe(401);
      const stranger = await newPair();
      expect((await handleAi(postAs(await mint('u', {}, stranger), '/api/ai/research', body), env, never)).status).toBe(401);
    });
    it('answers 503 when the server does not know the Firebase project', async () => {
      const res = await handleAi(post('/api/ai/research', body), { GEMINI_API_KEY: 'k' }, never);
      expect(res.status).toBe(503);
      expect((await res.json()).error).toBe('auth-not-configured');
    });
    it('429 after 5 dish creations in a day, per user, and the counter is separate per user', async () => {
      const ok = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"name":"D","ingredients":[],"steps":[]}' }] } }] }) });
      const t = await mint('capped-user');
      const compose = { description: 'dish desc', canonicalName: 'Dish', notes: 'n'.repeat(60) };
      const codes: number[] = [];
      for (let i = 0; i < 6; i++) codes.push((await handleAi(postAs(t, '/api/ai/compose', compose), withAuth({ GEMINI_API_KEY: 'k', GEMINI_MODEL: 'm' }), ok as any)).status);
      expect(codes.slice(0, 5).every((c) => c !== 429)).toBe(true);
      expect(codes[5]).toBe(429);
      const fresh = await handleAi(postAs(await mint('other-user'), '/api/ai/compose', compose), withAuth({ GEMINI_API_KEY: 'k', GEMINI_MODEL: 'm' }), ok as any);
      expect(fresh.status).not.toBe(429);
    });
    it('only echoes the app\'s own origins and refuses others', async () => {
      const req = (origin: string) => new Request('https://x.test/api/ai/status', { headers: { origin } });
      const good = await handleAi(req('https://fitplate.sudarsanmohanchander.workers.dev'), { GEMINI_API_KEY: 'k' });
      expect(good.headers.get('access-control-allow-origin')).toBe('https://fitplate.sudarsanmohanchander.workers.dev');
      const bad = await handleAi(req('https://evil.test'), { GEMINI_API_KEY: 'k' });
      expect(bad.status).toBe(403);
      expect(bad.headers.get('access-control-allow-origin')).toBeNull();
      const pre = await handleAi(new Request('https://x.test/api/ai/compose', { method: 'OPTIONS', headers: { origin: 'https://evil.test' } }), { GEMINI_API_KEY: 'k' });
      expect(pre.status).toBe(403);
    });
  });
});

describe('Groq first, Gemini fallback', () => {
  const groqOk = () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"a":1}' } }] }) });
  it('uses Groq when its key is set', async () => {
    const fetchImpl = jest.fn(async () => groqOk() as any);
    const r = await callAi({ env: { GROQ_API_KEY: 'g', GEMINI_API_KEY: 'k' }, fetchImpl, system: 's', prompt: 'p', schema: { type: 'object' }, search: false });
    expect(r.text).toBe('{"a":1}');
    expect(r.model).toMatch(/^groq:/);
    expect((fetchImpl.mock.calls[0] as any[])[0]).toContain('api.groq.com');
  });
  it('falls back to Gemini when Groq fails', async () => {
    const fetchImpl = jest.fn(async (url: string) => (url.includes('groq') ? ({ ok: false, status: 401, json: async () => ({}) } as any) : ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'gem' }] } }] }) } as any)));
    const r = await callAi({ env: { GROQ_API_KEY: 'g', GEMINI_API_KEY: 'k', GEMINI_MODEL: 'm' }, fetchImpl: fetchImpl as any, system: 's', prompt: 'p', search: false });
    expect(r.text).toBe('gem');
  });
  it('reports the Groq error when there is no Gemini key', async () => {
    const fetchImpl = jest.fn(async () => ({ ok: false, status: 429, json: async () => ({}) } as any));
    await expect(callAi({ env: { GROQ_API_KEY: 'g' }, fetchImpl: fetchImpl as any, system: 's', prompt: 'p', search: false })).rejects.toMatchObject({ code: 'quota' });
  });
});
