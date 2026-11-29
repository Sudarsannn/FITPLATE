/**
 * What FitPlate does with your past grocery orders (Blinkit, 28 Nov 2026).
 * Six ideas, all pure functions so Jest can test them:
 *   1. matchIngredient / pantryAdds   auto-pantry from orders
 *   2. myPrices                       what you actually paid, per research price unit
 *   3. freshness                      use-by clock for perishables you bought
 *   4. basketHealth                   a weekly grocery-basket check with swaps
 *   5. restockRadar                   staples you buy regularly that are probably running low
 *   6. spendPicture                   grocery and food-order spend this month
 */
import type { GroceryLine, GroceryOrder, PantryItem } from '../models/prefs';
import type { Ingredient } from '../models/research';
import { inPriceUnits, toBase } from './costToMake';
import { addAmount } from './pantry';
import { ingredientKey, normaliseName } from './vendors/basket';

const DAY = 86_400_000;
type Ing = Pick<Ingredient, 'id' | 'name' | 'aliases' | 'category' | 'standardUnit' | 'shelfLife'>;

// Brand and filler words in product names that never name an ingredient.
const NOISE = new Set(
  'amul mother dairy nandini aashirvaad fortune tata sampann organic india fresh farm fresho pure best premium natural select daily good life whole farmer licious country delight akshayakalpa milky mist heritage gowardhan britannia saffola everest mdh catch patanjali 24 mantra pro nature pouch pack combo value super taaza gold toned double homogenised new classic original'.split(' '),
);

/** Words of a name worth matching on. */
const words = (s: string) =>
  normaliseName(s)
    .split(' ')
    .filter((w) => w.length > 1 && !/^\d/.test(w) && !NOISE.has(w));

/**
 * The research ingredient a product name is about, or null. Longest alias or
 * name that appears as whole words wins ("toned milk" over "milk"); a name
 * that is only brand words matches nothing.
 */
export function matchIngredient(productName: string, ingredients: readonly Ing[], aliases: Readonly<Record<string, string>> = {}): Ing | null {
  const text = ` ${words(productName).join(' ')} `;
  if (text.trim() === '') return null;
  let best: { ing: Ing; len: number } | null = null;
  const byId = new Map(ingredients.map((i) => [i.id, i]));
  const consider = (phrase: string, ing: Ing | undefined) => {
    if (!ing) return;
    const p = words(phrase.replace(/,.*$/, '')).join(' ');
    if (!p || !text.includes(` ${p} `)) return;
    if (!best || p.length > best.len) best = { ing, len: p.length };
  };
  for (const ing of ingredients) {
    consider(ing.name, ing);
    for (const a of ing.aliases ?? []) consider(a, ing);
  }
  for (const [alias, id] of Object.entries(aliases)) consider(alias.replace(/-/g, ' '), byId.get(id));
  return best ? (best as { ing: Ing }).ing : null;
}

/** Fill in `ingredientId` on every line. */
export function tagOrders(orders: GroceryOrder[], ingredients: readonly Ing[], aliases: Readonly<Record<string, string>> = {}): GroceryOrder[] {
  return orders.map((o) => ({ ...o, items: o.items.map((l) => ({ ...l, ingredientId: l.ingredientId ?? matchIngredient(l.name, ingredients, aliases)?.id ?? null })) }));
}

/** Merge freshly fetched orders into the saved ones (same id → fresh wins), newest first, last `keepDays`. */
export function mergeOrders(saved: GroceryOrder[], fresh: GroceryOrder[], now = Date.now(), keepDays = 90): GroceryOrder[] {
  const byId = new Map(saved.map((o) => [o.id, o]));
  for (const o of fresh) byId.set(o.id, o.items.length || !byId.get(o.id) ? o : { ...o, items: byId.get(o.id)!.items });
  return [...byId.values()]
    .filter((o) => o.placedAt == null || now - o.placedAt <= keepDays * DAY)
    .sort((a, b) => (b.placedAt ?? 0) - (a.placedAt ?? 0))
    .slice(0, 80);
}

/** Total amount a line bought, in g / ml / pieces where known. */
export function lineAmount(l: GroceryLine): { quantity: number; unit: string } | null {
  if (l.packQty == null || !l.packUnit) return null;
  return { quantity: l.packQty * l.packs, unit: l.packUnit };
}

// ------------------------------------------------------------------ 1. auto-pantry

/** Orders not yet imported go into the pantry. Returns the new pantry and the ids now imported. */
export function pantryAdds(pantry: Record<string, PantryItem>, orders: GroceryOrder[], imported: readonly string[], nameOf: (id: string) => string | undefined, now = Date.now()): { pantry: Record<string, PantryItem>; imported: string[]; added: number } {
  let next = pantry;
  let added = 0;
  const done = new Set(imported);
  for (const o of [...orders].reverse()) {
    if (done.has(o.id)) continue;
    for (const l of o.items) {
      if (!l.ingredientId) continue;
      const amt = lineAmount(l);
      const name = nameOf(l.ingredientId) ?? l.name;
      next = addAmount(next, ingredientKey(l.ingredientId, name), { name, ingredientId: l.ingredientId }, amt?.quantity ?? null, amt?.unit ?? null, o.placedAt ?? now);
      added++;
    }
    done.add(o.id);
  }
  return { pantry: next, imported: [...done].slice(-200), added };
}

// ------------------------------------------------------------------ 2. your real prices

export type MyPrice = { ingredientId: string; perUnit: number; unit: string; paidInr: number; product: string; at: number | null };

/** Newest price paid per ingredient, converted to the research price unit (per kg, per litre, per piece…). */
export function myPrices(orders: GroceryOrder[], ingredientOf: (id: string) => Pick<Ingredient, 'standardUnit'> | undefined): Record<string, MyPrice> {
  const out: Record<string, MyPrice> = {};
  for (const o of orders) {
    for (const l of o.items) {
      if (!l.ingredientId || out[l.ingredientId] || l.priceInr == null || l.priceInr <= 0) continue;
      const ing = ingredientOf(l.ingredientId);
      const amt = lineAmount(l);
      const base = amt ? toBase(amt.quantity, amt.unit) : null;
      const units = base && ing?.standardUnit ? inPriceUnits(base, ing.standardUnit) : null;
      if (!units || units.estimated || units.units <= 0) continue;
      out[l.ingredientId] = { ingredientId: l.ingredientId, perUnit: Math.round((l.priceInr / units.units) * 100) / 100, unit: ing!.standardUnit!, paidInr: l.priceInr, product: l.name, at: o.placedAt };
    }
  }
  return out;
}

/** The ingredient with your own price as its current estimate (cost-to-make then uses it). */
export function withMyPrice<T extends Pick<Ingredient, 'id' | 'price' | 'standardUnit'>>(ing: T | undefined, mine: Readonly<Record<string, MyPrice>>): T | undefined {
  const p = ing && mine[ing.id];
  if (!ing || !p || p.unit !== ing.standardUnit) return ing;
  const est = { min: p.perUnit, max: p.perUnit, avg: p.perUnit };
  return { ...ing, price: ing.price ? { ...ing.price, currentEstimate: est } : ({ priceHistory: [], currentEstimate: est, method: 'single', trend: 'unknown', change30dPct: null, lastObserved: null, stale: false, seasonal: false } as Ingredient['price']) };
}

// ------------------------------------------------------------------ 3. freshness clock

/** Days the research shelf-life text gives (the shorter end; "in the fridge" counts), or a category default. */
export function shelfDays(ing: Pick<Ingredient, 'shelfLife' | 'category'> | undefined, productName = ''): number | null {
  const t = (ing?.shelfLife ?? '').toLowerCase();
  const m = t.match(/(\d+)\s*(?:[–-]|to)?\s*(\d+)?\s*(day|week|month)/);
  if (m) {
    const n = Number(m[1]);
    return m[3] === 'day' ? n : m[3] === 'week' ? n * 7 : n * 30;
  }
  const c = `${ing?.category ?? ''} ${productName}`.toLowerCase();
  if (/milk|curd|dahi|paneer|bread|meat|chicken|fish|mutton|prawn/.test(c)) return 2;
  if (/herb|coriander|spinach|palak|leaf|leaves|methi/.test(c)) return 3;
  if (/vegetable|fruit|egg/.test(c)) return 7;
  return null;
}

export type FreshItem = { key: string; ingredientId: string; name: string; boughtAt: number; useBy: number; daysLeft: number };

/** Perishables from recent orders, soonest first. Long-life items (over 30 days) and used-up ones are left out. */
export function freshness(orders: GroceryOrder[], ingredientOf: (id: string) => Ing | undefined, usedUp: Readonly<Record<string, number>>, now = Date.now()): FreshItem[] {
  const seen = new Map<string, FreshItem>();
  for (const o of orders) {
    if (o.placedAt == null) continue;
    for (const l of o.items) {
      if (!l.ingredientId) continue;
      const ing = ingredientOf(l.ingredientId);
      const days = shelfDays(ing, l.name);
      if (days == null || days > 30) continue;
      const key = ingredientKey(l.ingredientId, ing?.name ?? l.name);
      if (usedUp[key] != null && usedUp[key] >= o.placedAt) continue;
      if (seen.has(key)) continue; // newest order wins (orders are newest first)
      const useBy = o.placedAt + days * DAY;
      const daysLeft = Math.floor((useBy - now) / DAY);
      if (daysLeft < -2) continue;
      seen.set(key, { key, ingredientId: l.ingredientId, name: ing?.name ?? l.name, boughtAt: o.placedAt, useBy, daysLeft });
    }
  }
  return [...seen.values()].sort((a, b) => a.useBy - b.useBy);
}

// ------------------------------------------------------------------ 4. basket health

type Kind = 'protein' | 'veg' | 'fibre' | 'packaged' | 'sugary' | 'neutral';
const KIND_RULES: [Kind, RegExp][] = [
  ['sugary', /\b(cola|coke|pepsi|sprite|soft drink|soda|energy drink|juice drink|chocolate|candy|ice ?cream|cake|pastry|cookie|cookies|biscuit|biscuits|jam|syrup|sweet|mithai|donut)\b/],
  ['packaged', /\b(chips|crisps|namkeen|bhujia|nachos|instant noodles|maggi|cup noodles|frozen|fries|nuggets|sausage|salami|mayonnaise|mayo|ready to eat|cup ?a ?soup|popcorn|puffs|kurkure|lays)\b/],
  ['protein', /\b(egg|eggs|paneer|tofu|chicken|fish|mutton|prawn|dal|lentil|moong|masoor|chana|rajma|chole|soya|curd|dahi|greek yogurt|yogurt|milk|peanut|sprouts|whey)\b/],
  ['veg', /\b(spinach|palak|tomato|onion|carrot|cabbage|cauliflower|broccoli|beans|capsicum|cucumber|lauki|gourd|okra|bhindi|methi|coriander|potato|brinjal|peas|mushroom|lettuce|beetroot|pumpkin|apple|banana|orange|papaya|guava|pomegranate|mango|grapes|fruit|vegetable)\b/],
  ['fibre', /\b(oats|millet|ragi|jowar|bajra|brown rice|whole wheat|atta|multigrain|quinoa|flax|chia|poha|dalia)\b/],
];

export function kindOf(name: string): Kind {
  const n = name.toLowerCase();
  for (const [k, re] of KIND_RULES) if (re.test(n)) return k;
  return 'neutral';
}

const SWAPS: Record<'sugary' | 'packaged', string> = {
  sugary: 'Swap one sweet or fizzy item for fruit or plain curd with honey.',
  packaged: 'Swap a packet snack for roasted chana, makhana or peanuts.',
};

export type BasketHealth = { score: number; items: number; counts: Record<Kind, number>; notes: string[] } | null;

/** The last 7 days of grocery lines: 0-100 (more protein, veg and fibre; fewer packaged and sugary), with plain swaps. */
export function basketHealth(orders: GroceryOrder[], now = Date.now(), days = 7): BasketHealth {
  const counts: Record<Kind, number> = { protein: 0, veg: 0, fibre: 0, packaged: 0, sugary: 0, neutral: 0 };
  let n = 0;
  for (const o of orders) {
    if (o.placedAt == null || now - o.placedAt > days * DAY) continue;
    for (const l of o.items) {
      counts[kindOf(l.name)] += l.packs;
      n += l.packs;
    }
  }
  if (n === 0) return null;
  const good = counts.protein + counts.veg + counts.fibre;
  const bad = counts.packaged + counts.sugary;
  const score = Math.max(0, Math.min(100, Math.round(50 + (good / n) * 60 - (bad / n) * 80)));
  const notes: string[] = [];
  if (counts.sugary) notes.push(SWAPS.sugary);
  if (counts.packaged) notes.push(SWAPS.packaged);
  if (!counts.veg) notes.push('No vegetables or fruit this week: add two you like.');
  if (!counts.protein) notes.push('Little protein in the basket: eggs, paneer, dal or curd are easy adds.');
  if (!notes.length) notes.push('A balanced basket. Keep it up.');
  return { score, items: n, counts, notes: notes.slice(0, 3) };
}

// ------------------------------------------------------------------ 5. restock radar

export type Restock = { ingredientId: string; name: string; everyDays: number; lastAt: number; dueInDays: number };

/** Ingredients bought 3+ times: the usual gap between buys, and when the next is due. Due soonest first. */
export function restockRadar(orders: GroceryOrder[], nameOf: (id: string) => string | undefined, now = Date.now()): Restock[] {
  const dates = new Map<string, number[]>();
  for (const o of orders) {
    if (o.placedAt == null) continue;
    for (const l of o.items) {
      if (!l.ingredientId) continue;
      const list = dates.get(l.ingredientId) ?? [];
      if (!list.some((d) => Math.abs(d - o.placedAt!) < DAY / 2)) list.push(o.placedAt);
      dates.set(l.ingredientId, list);
    }
  }
  const out: Restock[] = [];
  for (const [id, list] of dates) {
    if (list.length < 3) continue;
    const sorted = [...list].sort((a, b) => a - b);
    const gaps = sorted.slice(1).map((d, i) => d - sorted[i]);
    const median = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
    const everyDays = Math.max(1, Math.round(median / DAY));
    const lastAt = sorted[sorted.length - 1];
    out.push({ ingredientId: id, name: nameOf(id) ?? id, everyDays, lastAt, dueInDays: Math.round((lastAt + everyDays * DAY - now) / DAY) });
  }
  return out.sort((a, b) => a.dueInDays - b.dueInDays);
}

// ------------------------------------------------------------------ 6. money picture

export type SpendPicture = { groceryInr: number; groceryOrders: number; foodInr: number; foodOrders: number; month: string };

/** This calendar month: grocery spend (Blinkit) and food-order spend (Swiggy, when connected). */
export function spendPicture(orders: GroceryOrder[], food: { placedAt: number | null; toPay: number | null }[], now = Date.now()): SpendPicture {
  const d = new Date(now);
  const start = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const inMonth = (t: number | null) => t != null && t >= start && t <= now;
  const g = orders.filter((o) => inMonth(o.placedAt));
  const f = food.filter((o) => inMonth(o.placedAt));
  return {
    groceryInr: Math.round(g.reduce((s, o) => s + (o.total ?? o.items.reduce((x, l) => x + (l.priceInr ?? 0), 0)), 0)),
    groceryOrders: g.length,
    foodInr: Math.round(f.reduce((s, o) => s + (o.toPay ?? 0), 0)),
    foodOrders: f.length,
    month: d.toLocaleString('en-IN', { month: 'long' }),
  };
}
