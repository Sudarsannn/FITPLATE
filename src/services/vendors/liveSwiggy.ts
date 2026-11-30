import { idToken } from '../ai/client';
import { FITPLATE_API_KEY, FITPLATE_API_URL } from './config';
import * as N from './normalize';
import { VendorError, type InstamartApi, type SwiggyFoodApi, type VendorErrorCode } from './types';

/**
 * Live Swiggy, through the local FitPlate server (server/fitplate-server.mjs),
 * which holds the Swiggy login and talks to Swiggy's official MCP servers.
 * Tokens never reach the app. Request and response bodies are never logged.
 */
type Server = 'im' | 'food';

const OFFLINE_MSG = hostedLoginMsg();
function hostedLoginMsg(): string {
  return FITPLATE_API_KEY ? 'Can’t reach the FitPlate server. Check your internet connection.' : 'Can’t reach the FitPlate server on this computer. Is `npm run server` running?';
}

/** Headers for the hosted server: the shared app key plus the signed-in user's Firebase ID token, so each user gets their own Swiggy login. */
const keyHeader = async (): Promise<Record<string, string>> => {
  if (!FITPLATE_API_KEY) return {};
  const token = await idToken();
  return { 'X-FitPlate-Key': FITPLATE_API_KEY, ...(token ? { Authorization: `Bearer ${token}` } : {}) };
};

/** True when the server is hosted off this computer, so login is by pasting the return address. */
export const hostedLogin = (): boolean => Boolean(FITPLATE_API_KEY);

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Swiggy limits how fast one login may call it. Calls go one at a time, at least this far apart. */
const MIN_GAP_MS = 400;
/** After "slow down", wait and try again this many times before telling the person. */
const RETRY_WAITS_MS = [1500, 3500, 7000];
/** Read-only answers that rarely change are reused for a short while instead of asking Swiggy again. */
const CACHE_MS: Record<string, number> = { get_addresses: 60_000, get_payment_options: 20_000 };
const cache = new Map<string, { at: number; data: unknown }>();
const inflight = new Map<string, Promise<unknown>>();
let lastCallAt = 0;
let queue: Promise<unknown> = Promise.resolve();

/** Forget remembered answers (after a login change or a new address). */
export function clearSwiggyCache(): void {
  cache.clear();
}

async function callOnce(server: Server, tool: string, args: Record<string, unknown>, base: string | null, fetcher: typeof fetch): Promise<unknown> {
  if (!base) throw new VendorError('OFFLINE', 'The FitPlate server is not set up on this device.');
  let res: Response;
  try {
    res = await fetcher(`${base}/api/swiggy/${server}/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await keyHeader()) },
      body: JSON.stringify({ tool, args }),
    });
  } catch {
    throw new VendorError('OFFLINE', OFFLINE_MSG);
  }
  let body: { ok?: boolean; data?: unknown; code?: VendorErrorCode; message?: string } = {};
  try {
    body = await res.json();
  } catch {
    // fall through to the status code
  }
  if (res.ok && body.ok) return body.data;
  const code: VendorErrorCode = body.code ?? (res.status === 401 ? 'AUTH' : res.status === 429 ? 'RATE_LIMIT' : res.status >= 500 ? 'SERVER' : 'OTHER');
  throw new VendorError(code, body.message ?? `Swiggy ${tool} failed (${res.status}).`);
}

export async function callSwiggy(server: Server, tool: string, args: Record<string, unknown> = {}, base = FITPLATE_API_URL, fetcher: typeof fetch = fetch): Promise<unknown> {
  const key = `${server}:${tool}:${JSON.stringify(args)}`;
  const ttl = CACHE_MS[tool];
  const hit = ttl ? cache.get(key) : undefined;
  if (hit && Date.now() - hit.at < ttl) return hit.data;
  const running = inflight.get(key);
  if (running) return running; // the same call already on its way: share it

  const job = queue.then(async () => {
    for (let attempt = 0; ; attempt++) {
      const wait = lastCallAt + MIN_GAP_MS - Date.now();
      if (wait > 0) await sleep(wait);
      lastCallAt = Date.now();
      try {
        const data = await callOnce(server, tool, args, base, fetcher);
        if (ttl) cache.set(key, { at: Date.now(), data });
        return data;
      } catch (e) {
        if (e instanceof VendorError && e.code === 'RATE_LIMIT' && attempt < RETRY_WAITS_MS.length) {
          await sleep(RETRY_WAITS_MS[attempt]);
          continue;
        }
        throw e;
      }
    }
  });
  queue = job.catch(() => undefined);
  inflight.set(key, job);
  try {
    return await job;
  } finally {
    inflight.delete(key);
  }
}

async function status(server: Server, base = FITPLATE_API_URL): Promise<{ connected: boolean }> {
  if (!base) return { connected: false };
  try {
    const r = await fetch(`${base}/api/swiggy/${server}/status`, { headers: await keyHeader() });
    const j = await r.json();
    return { connected: Boolean(j.connected) };
  } catch {
    throw new VendorError('OFFLINE', OFFLINE_MSG);
  }
}

const connectUrl = (server: Server, returnTo: string) => (FITPLATE_API_URL ? `${FITPLATE_API_URL}/api/swiggy/${server}/connect?return=${encodeURIComponent(returnTo)}` : null);

/** Hosted login step 1: the Swiggy sign-in address to open. `connected: true` means no sign-in is needed. */
export async function hostedAuthUrl(server: Server, base = FITPLATE_API_URL, fetcher: typeof fetch = fetch): Promise<{ connected: boolean; authUrl: string | null }> {
  if (!base) throw new VendorError('OFFLINE', 'The FitPlate server is not set up on this device.');
  let res: Response;
  try {
    res = await fetcher(`${base}/api/swiggy/${server}/auth-url`, { headers: await keyHeader() });
  } catch {
    throw new VendorError('OFFLINE', 'Can’t reach the FitPlate server.');
  }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new VendorError(res.status === 401 ? 'AUTH' : 'SERVER', j.message ?? 'Couldn’t start the Swiggy sign-in.');
  return { connected: Boolean(j.connected), authUrl: j.authUrl ?? null };
}

/** Hosted login step 2: send back the address Swiggy redirected to (or just the code). */
export async function hostedFinish(server: Server, text: string, base = FITPLATE_API_URL, fetcher: typeof fetch = fetch): Promise<void> {
  if (!base) throw new VendorError('OFFLINE', 'The FitPlate server is not set up on this device.');
  let res: Response;
  try {
    res = await fetcher(`${base}/api/swiggy/${server}/finish`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(await keyHeader()) }, body: JSON.stringify({ text }) });
  } catch {
    throw new VendorError('OFFLINE', 'Can’t reach the FitPlate server.');
  }
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.ok) throw new VendorError(j.code ?? 'OTHER', j.message ?? 'Swiggy didn’t accept that.');
}

/** Is the local FitPlate server running? */
export async function serverHealth(base = FITPLATE_API_URL): Promise<{ running: boolean; checkoutLive: boolean }> {
  if (!base) return { running: false, checkoutLive: false };
  try {
    const r = await fetch(`${base}/api/health`);
    const j = await r.json();
    return { running: Boolean(j.ok), checkoutLive: Boolean(j.checkoutLive) };
  } catch {
    return { running: false, checkoutLive: false };
  }
}

/** What Swiggy needs later (payment id, address) for each order placed in this session. */
const placed = new Map<string, { paasId?: string; addressId?: string }>();

/** Swiggy's tool list has no coupon or order-detail tools for Instamart, so those calls are skipped, not sent. */
const NO_COUPONS = new VendorError('OTHER', 'Swiggy has no coupon tool for Instamart, so coupons are not available here.');

export function createLiveInstamart(): InstamartApi {
  const call = (tool: string, args: Record<string, unknown> = {}) => callSwiggy('im', tool, args);
  return {
    mode: 'live',
    status: () => status('im'),
    connectUrl: (returnTo) => connectUrl('im', returnTo),
    disconnect: async () => {
      clearSwiggyCache();
      if (FITPLATE_API_URL) await fetch(`${FITPLATE_API_URL}/api/swiggy/im/logout`, { method: 'POST', headers: await keyHeader() }).catch(() => {});
    },
    getAddresses: async () => N.toAddresses(await call('get_addresses')),
    createAddress: async (text) => {
      clearSwiggyCache();
      const a = N.toAddress((await call('create_address', { address: text })) as unknown) ?? N.toAddresses(await call('get_addresses')).slice(-1)[0];
      if (!a) throw new VendorError('OTHER', 'Swiggy didn’t accept that address.');
      return a;
    },
    searchProducts: async (query, addressId) => N.toProducts(await call('search_products', { query, addressId })),
    yourGoToItems: async (addressId) => N.toProducts(await call('your_go_to_items', { addressId })),
    updateCart: async (addressId, items) => N.toCart(await call('update_cart', { addressId, items })),
    getCart: async (addressId) => N.toCart(await call('get_cart', { addressId })),
    clearCart: async () => {
      await call('clear_cart');
    },
    listCoupons: async () => [],
    applyCoupon: async () => {
      throw NO_COUPONS;
    },
    getPaymentOptions: async (addressId) => N.toPaymentMethods(await call('get_payment_options', { addressId })),
    checkout: async (addressId, paymentMethodId) => {
      const o = N.toPlacedOrder(await call('checkout', { addressId, paymentMethod: paymentMethodId }));
      placed.set(o.orderId, { paasId: o.paasId, addressId });
      return o;
    },
    checkPaymentStatus: async (orderId) => {
      const p = placed.get(orderId);
      return N.toPaymentStatus(await call('check_payment_status', { orderId, paasId: p?.paasId, addressId: p?.addressId }));
    },
    confirmOrder: async (orderId) => {
      const p = placed.get(orderId);
      await call('confirm_order', { orderId, paasId: p?.paasId, addressId: p?.addressId });
    },
    trackOrder: async (orderId) => {
      const p = placed.get(orderId);
      // get_delivery_status needs only the order and address; track_order also wants coordinates.
      const raw = p?.addressId ? await call('get_delivery_status', { orderId, addressId: p.addressId }) : await call('track_order', { orderId });
      return N.toTracking(raw, orderId);
    },
    getOrders: async () => N.toOrders(await call('get_orders')),
    getGroceryOrders: async () => {
      const raw = await call('get_orders');
      const out = N.toGroceryOrderLikes(raw);
      // Some responses list orders without their items: ask for the details of the latest few.
      // (Swiggy has no order-details tool for Instamart, so orders without items stay as they are.)
      return out;
    },
  };
}

export function createLiveFood(): SwiggyFoodApi {
  const call = (tool: string, args: Record<string, unknown> = {}) => callSwiggy('food', tool, args);
  return {
    mode: 'live',
    status: () => status('food'),
    connectUrl: (returnTo) => connectUrl('food', returnTo),
    getAddresses: async () => N.toAddresses(await call('get_addresses')),
    searchMenu: async (query, addressId, vegOnly) => N.toMenu(await call('search_menu', { query, addressId, vegFilter: vegOnly ? 1 : 0 })),
    searchRestaurants: async (query, addressId) => N.toRestaurants(await call('search_restaurants', { query, addressId })),
    getRestaurantMenu: async (restaurantId, addressId) => N.toMenu(await call('get_restaurant_menu', { restaurantId, addressId }), { id: restaurantId, name: null }),
    updateFoodCart: async (addressId, restaurantId, items) => N.toFoodCart(await call('update_food_cart', { addressId, restaurantId, items })),
    getFoodCart: async (addressId) => N.toFoodCart(await call('get_food_cart', { addressId })),
    flushFoodCart: async () => {
      await call('flush_food_cart');
    },
    getPaymentOptions: async (addressId) => N.toPaymentMethods(await call('get_payment_options', { addressId })),
    placeFoodOrder: async (addressId, paymentMethodId) => {
      const o = N.toPlacedOrder(await call('place_food_order', { addressId, paymentMethod: paymentMethodId }));
      placed.set(o.orderId, { paasId: o.paasId, addressId });
      return o;
    },
    checkPaymentStatus: async (orderId) => {
      const p = placed.get(orderId);
      return N.toPaymentStatus(await call('check_payment_status', { orderId, paasId: p?.paasId, addressId: p?.addressId }));
    },
    confirmOrder: async (orderId) => {
      const p = placed.get(orderId);
      await call('confirm_order', { orderId, paasId: p?.paasId, addressId: p?.addressId });
    },
    trackFoodOrder: async (orderId) => N.toTracking(await call('track_food_order', { orderId }), orderId),
    // get_food_orders needs an address: use the first saved one.
    getFoodOrders: async () => {
      const addr = N.toAddresses(await call('get_addresses'))[0];
      return N.toPastFoodOrders(await call('get_food_orders', addr ? { addressId: addr.id } : {}));
    },
  };
}

/** The page Swiggy sends you to after you sign in (it only works on localhost): the app catches it instead of loading it. */
export function isLoginReturn(url: string): boolean {
  try {
    const u = new URL(url);
    return (u.hostname === 'localhost' || u.hostname === '127.0.0.1') && /\/callback/.test(u.pathname) && (u.searchParams.has('code') || u.searchParams.has('error'));
  } catch {
    return false;
  }
}

/** Forget this user's Swiggy login on the server (both services). Best effort: used by Delete my data and Delete my account. */
export async function swiggyLogoutAll(base: string | null = FITPLATE_API_URL, fetcher: typeof fetch = fetch): Promise<void> {
  if (!base) return;
  const headers = await keyHeader();
  await Promise.all((['im', 'food'] as const).map((id) => fetcher(`${base}/api/swiggy/${id}/logout`, { method: 'POST', headers }).catch(() => {})));
  clearSwiggyCache();
}
