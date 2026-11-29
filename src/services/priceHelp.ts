import type { Ingredient } from '../models/research';
import { priceRow, type PriceRow } from './trends';

type Priced = Pick<Ingredient, 'id' | 'name' | 'standardUnit' | 'price' | 'seasonal'> & Partial<Pick<Ingredient, 'substitutes'>>;

export type PriceAlert = { id: string; name: string; row: PriceRow };

/** Idea 30a: items on the shopping list whose latest research price is cheaper than their usual. */
export function priceAlerts(ids: readonly (string | null)[], lookup: (id: string) => Priced | undefined): PriceAlert[] {
  const seen = new Set<string>();
  const out: PriceAlert[] = [];
  for (const id of ids) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const ing = lookup(id);
    const row = ing ? priceRow(ing) : null;
    if (ing && row && row.verdict === 'cheaper') out.push({ id, name: ing.name, row });
  }
  return out.sort((a, b) => (a.row.changePct ?? 0) - (b.row.changePct ?? 0));
}

export type CheaperSwap = { from: string; to: string; toId: string; saveInr: number; unit: string };

const clean = (n: string) => n.toLowerCase().replace(/\(.*?\)/g, '').replace(/,.*$/, '').trim();
const avg = (i: Priced) => i.price?.currentEstimate?.avg ?? null;

/**
 * Idea 30c: when an ingredient is dearer than usual, name a researched substitute that is a
 * known ingredient with a lower price in the same unit. Matches by name in the research's own
 * substitute text; nothing is invented.
 */
export function cheaperSwaps(ing: Priced, all: readonly Priced[]): CheaperSwap[] {
  const row = priceRow(ing);
  const mine = avg(ing);
  if (!row || row.verdict !== 'dearer' || mine == null || !ing.substitutes?.length) return [];
  const out: CheaperSwap[] = [];
  for (const sub of ing.substitutes) {
    const text = sub.toLowerCase();
    const hit = all.find((o) => {
      const n = clean(o.name);
      return o.id !== ing.id && n.length > 3 && o.standardUnit === ing.standardUnit && text.includes(n) && avg(o) != null && (avg(o) as number) < mine * 0.9;
    });
    if (hit && !out.some((x) => x.toId === hit.id)) out.push({ from: ing.name, to: hit.name, toId: hit.id, saveInr: Math.round(mine - (avg(hit) as number)), unit: row.unit });
  }
  return out.slice(0, 2);
}
