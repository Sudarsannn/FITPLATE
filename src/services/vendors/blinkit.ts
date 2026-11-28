import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import type { GroceryLine, GroceryOrder } from '../../models/prefs';

/**
 * Blinkit, read-only (28 Nov 2026). Blinkit has no public API, so this uses
 * the same calls the blinkit.com website makes (approach from a friend's
 * project, Venkatesh2304/splitwise): phone-number OTP sign-in, then the order
 * history and each order's item list. It never adds to a cart or pays.
 *
 * It runs on the PHONE, not on a server: Blinkit blocks cloud servers, and
 * this way the Blinkit login stays on the device (AsyncStorage) and never
 * reaches FitPlate's servers or the cloud sync. Unofficial: Blinkit can change
 * or block these calls at any time, so every screen treats failure as normal.
 * Not available on the website (the browser blocks calls to blinkit.com).
 */
const BASE = 'https://blinkit.com';
const SESSION_KEY = 'fitplate.blinkit.session.v1';
// The website's public request key (the same for every visitor).
const REQ_KEY = 'c0e6868e-1180-400c-be51-f473479f1f0a';

export type BlinkitSession = { deviceId: string; sessionUuid: string; authKey: string | null; accessToken: string | null; phone: string | null };

export class BlinkitError extends Error {
  constructor(
    public code: 'BLOCKED' | 'AUTH' | 'OFFLINE' | 'UNSUPPORTED' | 'OTHER',
    message: string,
  ) {
    super(message);
  }
}

export const blinkitSupported = () => Platform.OS !== 'web';

const hex = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
const uuid = () => `${hex(8)}-${hex(4)}-4${hex(3)}-a${hex(3)}-${hex(12)}`;

export async function loadSession(): Promise<BlinkitSession> {
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    if (raw) return JSON.parse(raw) as BlinkitSession;
  } catch {
    // fall through to a fresh session
  }
  const fresh: BlinkitSession = { deviceId: hex(16), sessionUuid: uuid(), authKey: null, accessToken: null, phone: null };
  await saveSession(fresh);
  return fresh;
}

async function saveSession(s: BlinkitSession) {
  try {
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(s));
  } catch {
    // the login works for this session from memory
  }
}

export async function blinkitSignOut(): Promise<void> {
  try {
    await AsyncStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

export async function blinkitStatus(): Promise<{ connected: boolean; phone: string | null }> {
  if (!blinkitSupported()) return { connected: false, phone: null };
  const s = await loadSession();
  return { connected: Boolean(s.accessToken), phone: s.phone };
}

function headers(s: BlinkitSession, withAuthKey = true): Record<string, string> {
  const h: Record<string, string> = {
    app_client: 'consumer_web',
    platform: 'mobile_web',
    req_key: REQ_KEY,
    device_id: s.deviceId,
    session_uuid: s.sessionUuid,
    referer: `${BASE}/`,
    origin: BASE,
    accept: 'application/json',
  };
  if (withAuthKey && s.authKey) h.auth_key = s.authKey;
  if (s.accessToken) h.access_token = s.accessToken;
  return h;
}

async function send(path: string, init: RequestInit): Promise<any> {
  if (!blinkitSupported()) throw new BlinkitError('UNSUPPORTED', 'Blinkit works in the phone app, not on the website.');
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, init);
  } catch {
    throw new BlinkitError('OFFLINE', 'Can’t reach Blinkit. Check your internet connection.');
  }
  if (res.status === 403) throw new BlinkitError('BLOCKED', 'Blinkit refused the request. Try again later, or on mobile data instead of Wi-Fi.');
  if (res.status === 401) throw new BlinkitError('AUTH', 'Blinkit signed you out. Connect again.');
  if (!res.ok) throw new BlinkitError('OTHER', `Blinkit answered ${res.status}.`);
  try {
    return await res.json();
  } catch {
    throw new BlinkitError('OTHER', 'Blinkit sent something FitPlate could not read.');
  }
}

async function ensureAuthKey(s: BlinkitSession): Promise<BlinkitSession> {
  if (s.authKey) return s;
  const j = await send('/v2/accounts/auth_key/', { method: 'GET', headers: headers(s, false) });
  const next = { ...s, authKey: typeof j?.auth_key === 'string' ? j.auth_key : null };
  await saveSession(next);
  return next;
}

const form = (o: Record<string, string>) =>
  Object.entries(o)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');

/** Step 1: Blinkit texts an OTP to this number. */
export async function blinkitSendOtp(phone: string): Promise<void> {
  const digits = phone.replace(/\D/g, '').slice(-10);
  if (digits.length !== 10) throw new BlinkitError('OTHER', 'Enter your 10-digit mobile number.');
  const s = await ensureAuthKey({ ...(await loadSession()), phone: digits });
  await saveSession(s);
  const j = await send('/v2/accounts/', { method: 'POST', headers: { ...headers(s), 'content-type': 'application/x-www-form-urlencoded' }, body: form({ user_phone: digits }) });
  if (!(j?.sms_sent || j?.success || j?.login)) throw new BlinkitError('OTHER', String(j?.message ?? 'Blinkit didn’t send the OTP.'));
}

/** Step 2: the OTP from the SMS. */
export async function blinkitVerifyOtp(otp: string): Promise<void> {
  const s = await ensureAuthKey(await loadSession());
  if (!s.phone) throw new BlinkitError('OTHER', 'Send the OTP first.');
  const j = await send('/v2/accounts/verify/phone/code/', {
    method: 'POST',
    headers: { ...headers(s), 'content-type': 'application/x-www-form-urlencoded' },
    body: form({ user_phone: s.phone, verify_code: otp.trim() }),
  });
  const token = j?.access_token ?? j?.token ?? j?.data?.access_token ?? null;
  if (!token) throw new BlinkitError('AUTH', String(j?.message ?? 'That OTP didn’t work. Check it and try again.'));
  await saveSession({ ...s, accessToken: String(token) });
}

/** Past orders with their items (newest first). `limitDetails` caps the per-order detail calls. */
export async function blinkitFetchOrders(now = Date.now(), limitDetails = 15): Promise<GroceryOrder[]> {
  const s = await ensureAuthKey(await loadSession());
  if (!s.accessToken) throw new BlinkitError('AUTH', 'Connect Blinkit first.');
  const h = { ...headers(s), 'content-type': 'application/json' };
  const list = parseOrderHistory(await send('/v1/layout/order_history', { method: 'POST', headers: h, body: '{}' }), now);
  for (const o of list.slice(0, limitDetails)) {
    if (!o.cartId) continue;
    try {
      const d = parseOrderDetails(await send(`/v1/layout/order_details_v2?order_id=${encodeURIComponent(o.id)}&cart_id=${encodeURIComponent(o.cartId)}`, { method: 'POST', headers: h, body: '{}' }));
      if (d) {
        o.items = d.items;
        if (d.total) o.total = d.total;
      }
    } catch (e) {
      if (e instanceof BlinkitError && (e.code === 'AUTH' || e.code === 'BLOCKED')) throw e;
      // keep the summary items for this order
    }
  }
  return list.map(({ cartId: _c, ...o }) => o);
}

// ------------------------------------------------------------------ parsing (pure)

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "Today, 9:41 pm" / "Yesterday, ..." / "19 Sep, 12:41 am" / "Placed on 19 Sep 2026" → ms (IST-agnostic: local time), or null. */
export function parsePlacedAt(text: string | null | undefined, now = Date.now()): number | null {
  if (!text) return null;
  const t = text.toLowerCase();
  const base = new Date(now);
  let day: Date | null = null;
  if (/\btoday\b/.test(t)) day = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  else if (/\byesterday\b/.test(t)) day = new Date(base.getFullYear(), base.getMonth(), base.getDate() - 1);
  else {
    const m = t.match(/(\d{1,2})\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*,?\s*(\d{4})?/);
    if (m) {
      const month = MONTHS.indexOf(m[2]);
      let year = m[3] ? Number(m[3]) : base.getFullYear();
      if (!m[3] && new Date(year, month, Number(m[1])).getTime() > now + 86_400_000) year -= 1;
      day = new Date(year, month, Number(m[1]));
    }
  }
  if (!day) return null;
  const tm = t.match(/(\d{1,2}):(\d{2})\s*(am|pm)?/);
  if (tm) {
    let h = Number(tm[1]) % 12;
    if (tm[3] === 'pm') h += 12;
    if (!tm[3]) h = Number(tm[1]);
    day.setHours(h, Number(tm[2]));
  }
  return day.getTime();
}

/** "500 ml x 2", "x 3", "2 x 1 kg" → how many packs. */
export function packCount(text: string | null | undefined): number {
  if (!text) return 1;
  const m = text.match(/x\s*(\d+)\s*$/i) ?? text.match(/^\s*(\d+)\s*x/i) ?? text.match(/x\s*(\d+)(?!\s*(?:g|kg|ml|l|gm|grams|liter|litre|pcs|pc|pack|packs)\b)/i);
  return m ? Math.max(1, Number(m[1])) : 1;
}

/** The pack size in a product name or subtitle: "Toned Milk 500 ml" → 500 ml; "Eggs (Pack of 6)" → 6 pieces. */
export function packSize(text: string | null | undefined): { quantity: number; unit: string } | null {
  if (!text) return null;
  const m = text.match(/(\d+(?:\.\d+)?)\s*(kg|g|gm|gms|grams?|ml|l|ltr|litres?|liters?|pcs|pieces?|pc|units?)\b/i);
  if (m) {
    const u = m[2].toLowerCase();
    const unit = /^(g|gm|gms|grams?)$/.test(u) ? 'g' : u === 'kg' ? 'kg' : u === 'ml' ? 'ml' : /^(l|ltr|litres?|liters?)$/.test(u) ? 'l' : 'pieces';
    return { quantity: Number(m[1]), unit };
  }
  const p = text.match(/pack of\s*(\d+)/i) ?? text.match(/(\d+)\s*(?:eggs|nos?)\b/i);
  return p ? { quantity: Number(p[1]), unit: 'pieces' } : null;
}

const rupees = (s: string | null | undefined): number | null => {
  const all = String(s ?? '').match(/₹\s*([0-9,]+(?:\.\d+)?)/g);
  if (!all) return null;
  return Number(all[all.length - 1].replace(/[₹,\s]/g, ''));
};

export function toLine(name: string, subtitle: string | null, priceInr: number | null): GroceryLine {
  const pack = packSize(subtitle) ?? packSize(name);
  return { name: name.trim(), variant: subtitle?.trim() || null, priceInr, packs: packCount(subtitle), packQty: pack?.quantity ?? null, packUnit: pack?.unit ?? null, ingredientId: null };
}

type ListedOrder = GroceryOrder & { cartId: string | null };

/** The order history page (Blinkit's server-driven layout). Items here are names only; details add prices. */
export function parseOrderHistory(root: unknown, now = Date.now()): ListedOrder[] {
  const out: ListedOrder[] = [];
  const visit = (node: any): void => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== 'object') return;
    const type = String(node.widget_type ?? node.type ?? node.id ?? '');
    if (type.includes('order_history_container_vr')) {
      const common = node.tracking?.common_attributes ?? {};
      const id = common.order_id != null ? String(common.order_id).trim() : null;
      const deeplink = String(common.deeplink ?? JSON.stringify(node.data?.click_action ?? {}));
      const cartId = deeplink.match(/cart_id=(\d+)/)?.[1] ?? null;
      let total: number | null = null;
      let placedAt: number | null = null;
      const names: string[] = [];
      for (const it of node.data?.items ?? []) {
        const d = it?.data ?? {};
        if (d.left_underlined_subtitle) total = rupees(d.left_underlined_subtitle.text) ?? total;
        if (d.subtitle) placedAt = parsePlacedAt(d.subtitle.text, now) ?? placedAt;
        for (const h of d.horizontal_item_list ?? []) {
          const t = h?.data?.image?.accessibility_text?.text;
          if (t) names.push(String(t));
        }
      }
      if (id && !out.some((o) => o.id === id)) out.push({ id, vendor: 'blinkit', placedAt, total, cartId, items: names.map((n) => toLine(n, null, null)) });
      return;
    }
    Object.values(node).forEach(visit);
  };
  visit(root);
  return out;
}

/** One order's detail page: each item with its price, plus the bill total. */
export function parseOrderDetails(data: any): { items: GroceryLine[]; total: number | null } | null {
  if (!data?.is_success) return null;
  const items: GroceryLine[] = [];
  let total: number | null = null;
  for (const snip of data.response?.snippets ?? []) {
    const type = String(snip?.widget_type ?? '');
    const d = snip?.data ?? {};
    if (type.includes('z_v3_image_text_snippet') || JSON.stringify(snip?.tracking ?? {}).includes('order_details_list')) {
      const name = d.title?.text;
      if (name) items.push(toLine(String(name), d.subtitle1?.text ?? null, rupees(d.subtitle3?.text)));
    } else if (type.includes('cart_bill_item')) {
      const left = String(d.left_header?.text ?? '').toLowerCase();
      const v = Number(String(d.right_header?.text ?? '').replace(/[^\d.]/g, ''));
      if (left.includes('bill total') && v > 0) total = v;
    }
  }
  return items.length ? { items, total } : null;
}
