/**
 * Live Swiggy on the Cloudflare Worker: the always-on version of
 * server/fitplate-server.mjs, so the phone app needs no Mac.
 *
 * Same routes as the Mac server (the app code is unchanged):
 *   GET  /api/health
 *   GET  /api/swiggy/:id/status        id = im (Instamart) | food
 *   GET  /api/swiggy/:id/auth-url      step 1 of the login: the Swiggy sign-in address
 *   POST /api/swiggy/:id/finish        step 2: the pasted localhost/callback address (or code)
 *   POST /api/swiggy/:id/logout
 *   GET  /api/swiggy/:id/tools
 *   POST /api/swiggy/:id/call          { tool, args }
 *
 * Settings (Cloudflare dashboard > Workers > fitplate > Settings > Variables and Secrets):
 *   FITPLATE_ACCESS_KEY  Secret, required. The app sends it as X-FitPlate-Key. Without it every route answers 503.
 *   CHECKOUT_LIVE        Optional text "true" to allow real orders. Off by default.
 * Binding: Workers KV namespace bound as SWIGGY (wrangler.jsonc). Holds the Swiggy login so it
 * survives between requests. Without it every route answers 503.
 *
 * Workers keep nothing between requests, so each request opens a fresh MCP
 * connection with the login read from KV. Bodies, phone numbers and tokens are never logged.
 */
import { UnauthorizedError } from '@modelcontextprotocol/sdk/client/auth.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { CfWorkerJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/cfworker';

import { hashId, verifyFirebaseToken } from '../ai/guard.js';
import tools from '../lib/tools.cjs';

const { ALLOWED, ORDER_TOOLS, adaptArgs, errorCode, parsePastedLogin, parseToolResult } = tools;

export const SERVERS = { im: 'https://mcp.swiggy.com/im', food: 'https://mcp.swiggy.com/food' };
const PENDING_TTL = 15 * 60; // seconds a started login stays valid
const TOOLS_TTL = 24 * 60 * 60;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

/** Constant-time compare without Node's Buffer. */
export function sameKey(provided, expected) {
  const a = new TextEncoder().encode(String(provided ?? ''));
  const b = new TextEncoder().encode(String(expected ?? ''));
  if (b.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

const randomHex = (n = 16) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, '0')).join('');

/** The Swiggy login for one server, read from and written back to KV. */
export async function loadConnection(kv, sid, redirectUri, extra = {}, base = SERVERS[id]) {
  const key = `swiggy:${sid}:auth`;
  const saved = (await kv.get(key, 'json')) || {};
  const auth = { clientInformation: saved.clientInformation, tokens: saved.tokens, codeVerifier: extra.codeVerifier, authUrl: undefined };
  const writes = [];
  const persist = () => {
    writes.push(
      !auth.tokens && !auth.clientInformation
        ? kv.delete(key)
        : kv.put(key, JSON.stringify({ clientInformation: auth.clientInformation, tokens: auth.tokens })),
    );
  };
  const provider = {
    get redirectUrl() {
      return redirectUri;
    },
    get clientMetadata() {
      return {
        client_name: 'FitPlate',
        redirect_uris: [redirectUri],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      };
    },
    state: () => extra.state ?? '',
    clientInformation: () => auth.clientInformation,
    saveClientInformation: (info) => {
      auth.clientInformation = info;
      persist();
    },
    tokens: () => auth.tokens,
    saveTokens: (t) => {
      auth.tokens = t;
      persist();
    },
    redirectToAuthorization: (url) => {
      auth.authUrl = url.toString();
    },
    saveCodeVerifier: (v) => {
      auth.codeVerifier = v;
    },
    codeVerifier: () => {
      if (!auth.codeVerifier) throw new Error('No code verifier saved');
      return auth.codeVerifier;
    },
    invalidateCredentials: (scope) => {
      if (scope === 'all' || scope === 'tokens') auth.tokens = undefined;
      if (scope === 'all' || scope === 'client') auth.clientInformation = undefined;
      if (scope === 'all' || scope === 'verifier') auth.codeVerifier = undefined;
      persist();
    },
  };
  const transport = () => new StreamableHTTPClientTransport(new URL(base), { authProvider: provider });
  const open = async () => {
    const c = new Client({ name: 'fitplate', version: '1.0.0' }, { jsonSchemaValidator: new CfWorkerJsonSchemaValidator() });
    await c.connect(transport());
    return c;
  };
  return { auth, provider, transport, open, flush: () => Promise.all(writes) };
}

async function toolSchemas(kv, sid, client) {
  const key = `swiggy:${sid}:tools`;
  const cached = await kv.get(key, 'json');
  if (cached) return new Map(Object.entries(cached));
  const listed = await client.listTools();
  const map = Object.fromEntries(listed.tools.map((t) => [t.name, t.inputSchema]));
  await kv.put(key, JSON.stringify(map), { expirationTtl: TOOLS_TTL });
  return new Map(Object.entries(map));
}

const close = async (c) => {
  try {
    await c?.close();
  } catch {
    // ignore
  }
};

/** Handles /api/health and /api/swiggy/*. Returns null for any other path. */
export async function handleSwiggy(request, env, fetchImpl = fetch) {
  const url = new URL(request.url);
  const kv = env.SWIGGY;
  const accessKey = env.FITPLATE_ACCESS_KEY || '';
  const checkoutLive = env.CHECKOUT_LIVE === 'true';
  const redirectUri = env.SWIGGY_REDIRECT_URI || 'http://localhost:8787/callback';
  // Test hook only: point a server at a stand-in (e.g. SWIGGY_MCP_IM=http://localhost:3000/mcp).
  const base = (sid) => env[`SWIGGY_MCP_${sid.toUpperCase()}`] || SERVERS[sid];

  if (url.pathname === '/api/health') {
    if (!kv || !accessKey) return json({ ok: false, checkoutLive: false, message: 'Swiggy server not set up (KV binding SWIGGY or FITPLATE_ACCESS_KEY missing).' }, 503);
    return json({ ok: true, checkoutLive });
  }

  const parts = url.pathname.split('/').filter(Boolean); // api swiggy im call
  if (parts[0] !== 'api' || parts[1] !== 'swiggy') return null;
  const id = parts[2];
  const action = parts[3];
  if (!SERVERS[id]) return json({ ok: false, code: 'OTHER', message: 'Not found' }, 404);
  if (!kv || !accessKey) return json({ ok: false, code: 'SERVER', message: 'The Swiggy server is not set up yet.' }, 503);
  if (!sameKey(request.headers.get('x-fitplate-key') ?? url.searchParams.get('key'), accessKey)) {
    return json({ ok: false, code: 'AUTH', message: 'Wrong or missing FitPlate access key.' }, 401);
  }

  // Each signed-in user gets their own Swiggy login: everything is stored under a hash of their Firebase uid.
  if (!env.FIREBASE_PROJECT_ID) {
    return json({ ok: false, code: 'SERVER', message: 'The Swiggy server needs FIREBASE_PROJECT_ID set, so each person gets their own login.' }, 503);
  }
  const bearer = /^Bearer (.+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  const uid = await verifyFirebaseToken(bearer, env.FIREBASE_PROJECT_ID, fetchImpl);
  if (!uid) return json({ ok: false, code: 'AUTH', message: 'Sign in to FitPlate with Google to connect Swiggy.' }, 401);
  const sid = `${await hashId(uid)}:${id}`; // storage scope for this user and this Swiggy service

  try {
    if (action === 'status') {
      const saved = await kv.get(`swiggy:${sid}:auth`, 'json');
      return json({ connected: Boolean(saved && saved.tokens) });
    }

    if (action === 'auth-url') {
      const state = randomHex();
      const conn = await loadConnection(kv, sid, redirectUri, { state }, base(id));
      let client = null;
      try {
        client = await conn.open();
      } catch (e) {
        if (!(e instanceof UnauthorizedError) && !conn.auth.authUrl) {
          await conn.flush();
          console.log(`[swiggy] ${id} auth-url failed: ${errorCode(e)}`);
          return json({ ok: false, code: 'SERVER', message: 'Couldn’t reach Swiggy’s sign-in.' }, 502);
        }
      }
      await close(client);
      if (!conn.auth.authUrl) {
        await conn.flush();
        return json({ ok: true, connected: true, authUrl: null });
      }
      const pending = JSON.stringify({ codeVerifier: conn.auth.codeVerifier, at: Date.now(), sid });
      await Promise.all([
        conn.flush(),
        kv.put(`swiggy:pending:${state}`, pending, { expirationTtl: PENDING_TTL }),
        kv.put(`swiggy:${sid}:lastPending`, JSON.stringify({ state }), { expirationTtl: PENDING_TTL }),
      ]);
      return json({ ok: true, connected: false, authUrl: conn.auth.authUrl });
    }

    if (action === 'finish' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const parsed = parsePastedLogin(body && body.text);
      const state = parsed && (parsed.state || ((await kv.get(`swiggy:${sid}:lastPending`, 'json')) || {}).state);
      const pending = state ? await kv.get(`swiggy:pending:${state}`, 'json') : null;
      if (!parsed || !pending || (pending.sid && pending.sid !== sid)) {
        return json({ ok: false, code: 'OTHER', message: 'That doesn’t look like the Swiggy return address. Tap Connect again and paste the whole address.' }, 400);
      }
      await kv.delete(`swiggy:pending:${state}`);
      const conn = await loadConnection(kv, sid, redirectUri, { state, codeVerifier: pending.codeVerifier }, base(id));
      try {
        await conn.transport().finishAuth(parsed.code);
      } catch (e) {
        await conn.flush();
        console.log(`[swiggy] ${id} finish failed: ${errorCode(e)}`);
        return json({ ok: false, code: errorCode(e), message: 'Swiggy didn’t accept that code. Codes work once and expire quickly; tap Connect again.' }, 400);
      }
      await conn.flush();
      console.log(`[swiggy] ${id} connected`);
      return json({ ok: true, connected: true });
    }

    if (action === 'logout' && request.method === 'POST') {
      await Promise.all([kv.delete(`swiggy:${sid}:auth`), kv.delete(`swiggy:${sid}:tools`)]);
      return json({ ok: true });
    }

    if (action === 'tools' || (action === 'call' && request.method === 'POST')) {
      let tool = null;
      let args = {};
      if (action === 'call') {
        const body = await request.json().catch(() => ({}));
        tool = body.tool;
        args = body.args ?? {};
        if (!ALLOWED[id].includes(tool)) return json({ ok: false, code: 'UNSUPPORTED', message: `FitPlate doesn’t use ${tool}.` }, 400);
        if (ORDER_TOOLS.has(tool) && !checkoutLive) {
          return json({ ok: false, code: 'NOT_LIVE', message: 'Real orders are switched off. Set CHECKOUT_LIVE=true on the Worker to place one.' }, 403);
        }
      }
      const conn = await loadConnection(kv, sid, redirectUri, {}, base(id));
      if (!conn.auth.tokens) return json({ ok: false, code: 'AUTH', message: 'Connect Swiggy first.' }, 401);
      let client = null;
      const started = Date.now();
      try {
        client = await conn.open();
        const schemas = await toolSchemas(kv, sid, client);
        if (action === 'tools') return json({ ok: true, tools: Object.fromEntries(schemas) });
        const schema = schemas.get(tool);
        if (!schema) return json({ ok: false, code: 'UNSUPPORTED', message: `Swiggy's ${id} server has no tool called ${tool}.` }, 400);
        const { args: adapted, missing } = adaptArgs(args, schema);
        if (missing.length) return json({ ok: false, code: 'OTHER', message: `${tool} needs ${missing.join(', ')}.` }, 400);
        const result = await client.callTool({ name: tool, arguments: adapted });
        const data = parseToolResult(result);
        if (result.isError) throw Object.assign(new Error(typeof data?.text === 'string' ? data.text.slice(0, 200) : `${tool} failed`), { data });
        console.log(`[swiggy] ${id}.${tool} ok ${Date.now() - started}ms`);
        return json({ ok: true, data });
      } catch (e) {
        const code = errorCode(e);
        console.log(`[swiggy] ${id}.${tool ?? 'tools'} ${code} ${Date.now() - started}ms`);
        if (code === 'AUTH') await kv.delete(`swiggy:${sid}:auth`);
        const status = code === 'AUTH' ? 401 : code === 'RATE_LIMIT' ? 429 : code === 'SERVER' ? 502 : 400;
        return json({ ok: false, code, message: code === 'AUTH' ? 'Swiggy signed you out. Connect again.' : String(e.message || 'Swiggy request failed').slice(0, 200) }, status);
      } finally {
        await close(client);
        await conn.flush(); // refreshed tokens
      }
    }

    return json({ ok: false, code: 'OTHER', message: 'Not found' }, 404);
  } catch (e) {
    console.log(`[swiggy] error ${errorCode(e)}`);
    return json({ ok: false, code: errorCode(e), message: 'The FitPlate server hit an error.' }, 500);
  }
}
