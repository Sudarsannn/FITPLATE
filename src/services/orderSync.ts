import type { GroceryOrder, PantryItem } from '../models/prefs';
import type { GroceryOrderLike } from './vendors/types';
import { mergeOrders, pantryAdds, tagOrders } from './groceries';
import type { Ingredient } from '../models/research';

/**
 * Past orders from Swiggy Instamart and Blinkit into "what I have" (review 29 Nov, section 5).
 * Zepto has no way in, so it is never synced. Pure: the caller passes the fetchers.
 */
export type SyncMode = 'off' | 'daily' | 'twice';
export const SYNC_LABEL: Record<SyncMode, string> = { off: 'Only when I tap Sync', daily: 'Once a day', twice: 'Twice a day' };
const HOUR = 3_600_000;

export function dueForSync(mode: SyncMode | undefined, lastAt: number | undefined, now: number): boolean {
  if (!mode || mode === 'off') return false;
  if (lastAt == null) return true;
  return now - lastAt >= (mode === 'twice' ? 12 : 24) * HOUR;
}

export const fromInstamart = (o: GroceryOrderLike): GroceryOrder => ({
  id: `instamart-${o.id}`,
  vendor: 'instamart',
  placedAt: o.placedAt,
  total: o.total,
  items: o.items.map((i) => ({ name: i.name, variant: null, priceInr: i.priceInr, packs: i.quantity, packQty: null, packUnit: null, ingredientId: null })),
});

export type SyncResult = { orders: GroceryOrder[]; imported: string[]; pantry: Record<string, PantryItem>; added: number; read: number; problems: string[] };

export async function syncPastOrders(input: {
  fetchers: { name: string; run: () => Promise<GroceryOrder[]> }[];
  orders: GroceryOrder[];
  pantry: Record<string, PantryItem>;
  imported: readonly string[];
  ingredients: readonly Ingredient[];
  aliases: Readonly<Record<string, string>>;
  nameOf: (id: string) => string | undefined;
  now?: number;
}): Promise<SyncResult> {
  const now = input.now ?? Date.now();
  let merged = input.orders;
  let read = 0;
  const problems: string[] = [];
  for (const f of input.fetchers) {
    try {
      const got = tagOrders(await f.run(), input.ingredients, input.aliases);
      read += got.length;
      merged = mergeOrders(merged, got, now);
    } catch (e) {
      problems.push(`${f.name}: ${e instanceof Error ? e.message : 'could not sync'}`);
    }
  }
  const p = pantryAdds(input.pantry, merged, input.imported, input.nameOf, now);
  return { orders: merged, imported: p.imported, pantry: p.pantry, added: p.added, read, problems };
}
