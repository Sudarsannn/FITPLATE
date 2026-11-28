import { describe, expect, it } from '@jest/globals';

import { getIngredient, ingredientAliases, researchIngredients } from '../data/research';
import type { GroceryOrder } from '../models/prefs';
import { basketHealth, freshness, matchIngredient, mergeOrders, myPrices, pantryAdds, restockRadar, shelfDays, spendPicture, tagOrders, withMyPrice } from '../services/groceries';
import { packCount, packSize, parseOrderDetails, parseOrderHistory, parsePlacedAt, toLine } from '../services/vendors/blinkit';

const NOW = new Date(2026, 10, 28, 20, 0).getTime();
const DAY = 86_400_000;
const nameOf = (id: string) => getIngredient(id)?.name;

describe('blinkit parsing', () => {
  it('reads pack size and count', () => {
    expect(packSize('Amul Taaza Toned Milk 500 ml')).toEqual({ quantity: 500, unit: 'ml' });
    expect(packSize('Farm Eggs (Pack of 6)')).toEqual({ quantity: 6, unit: 'pieces' });
    expect(packSize('Aashirvaad Atta 5 kg')).toEqual({ quantity: 5, unit: 'kg' });
    expect(packCount('500 ml x 2')).toBe(2);
    expect(packCount('1 kg')).toBe(1);
  });
  it('reads Blinkit dates', () => {
    expect(new Date(parsePlacedAt('Today, 9:41 pm', NOW)!).getHours()).toBe(21);
    expect(new Date(parsePlacedAt('Placed on 19 Sep, 12:41 am', NOW)!).getMonth()).toBe(8);
    expect(parsePlacedAt('Recently', NOW)).toBeNull();
  });
  it('parses the order history layout and order details', () => {
    const history = {
      response: {
        snippets: [
          {
            widget_type: 'order_history_container_vr',
            tracking: { common_attributes: { order_id: 123, deeplink: 'grofers://order?cart_id=999' } },
            data: {
              items: [
                { data: { left_underlined_subtitle: { text: '₹245' } } },
                { data: { subtitle: { text: 'Yesterday, 8:10 pm' } } },
                { data: { horizontal_item_list: [{ data: { image: { accessibility_text: { text: 'Tomato (Tamatar) 500 g' } } } }] } },
              ],
            },
          },
        ],
      },
    };
    const [o] = parseOrderHistory(history, NOW);
    expect(o).toMatchObject({ id: '123', cartId: '999', total: 245 });
    expect(o.items[0].name).toBe('Tomato (Tamatar) 500 g');
    const details = parseOrderDetails({
      is_success: true,
      response: {
        snippets: [
          { widget_type: 'z_v3_image_text_snippet', data: { title: { text: 'Amul Taaza Toned Milk' }, subtitle1: { text: '500 ml x 2' }, subtitle3: { text: '₹56' } } },
          { widget_type: 'cart_bill_item', data: { left_header: { text: 'Bill total' }, right_header: { text: '₹80' } } },
        ],
      },
    });
    expect(details?.total).toBe(80);
    expect(details?.items[0]).toMatchObject({ packs: 2, packQty: 500, packUnit: 'ml', priceInr: 56 });
  });
});

const order = (id: string, daysAgo: number, lines: [string, string | null, number | null][]): GroceryOrder => ({
  id,
  vendor: 'blinkit',
  placedAt: NOW - daysAgo * DAY,
  total: null,
  items: lines.map(([n, sub, p]) => toLine(n, sub, p)),
});

describe('grocery ideas', () => {
  const orders = tagOrders(
    [
      order('a', 1, [['Fresh Tomato', '1 kg', 40], ['Lays Classic Chips', '52 g x 2', 40], ['Paneer Fresh', '200 g', 90]]),
      order('b', 8, [['Fresh Tomato', '500 g', 22]]),
      order('c', 15, [['Fresh Tomato', '500 g', 25]]),
    ],
    researchIngredients,
    ingredientAliases,
  );
  it('matches products to research ingredients and ignores brand-only names', () => {
    expect(matchIngredient('Fresh Tomato', researchIngredients, ingredientAliases)?.id).toBe('tomato');
    expect(matchIngredient('Amul Taaza', researchIngredients, ingredientAliases)).toBeNull();
  });
  it('fills the pantry once per order', () => {
    const r = pantryAdds({}, orders, [], nameOf, NOW);
    expect(r.added).toBeGreaterThan(0);
    expect(r.pantry.tomato.quantity).toBe(2000);
    const again = pantryAdds(r.pantry, orders, r.imported, nameOf, NOW);
    expect(again.added).toBe(0);
  });
  it('turns what you paid into a per-unit price and uses it for cost', () => {
    const mine = myPrices(orders, getIngredient);
    expect(mine.tomato.perUnit).toBe(40);
    expect(withMyPrice(getIngredient('tomato'), mine)?.price?.currentEstimate?.avg).toBe(40);
  });
  it('freshness, basket health, restock and spend', () => {
    expect(shelfDays({ shelfLife: 'About 5 to 7 days in the fridge', category: 'Vegetable' })).toBe(5);
    const fresh = freshness(orders, getIngredient, {}, NOW);
    expect(fresh.find((f) => f.ingredientId === 'tomato')).toBeTruthy();
    const h = basketHealth(orders, NOW)!;
    expect(h.counts.packaged).toBe(2);
    expect(h.notes.join(' ')).toMatch(/packet snack/);
    const radar = restockRadar(orders, nameOf, NOW);
    expect(radar[0]).toMatchObject({ ingredientId: 'tomato', everyDays: 7 });
    expect(spendPicture(orders, [{ placedAt: NOW - DAY, toPay: 300 }], NOW).foodInr).toBe(300);
  });
  it('merges and trims saved orders', () => {
    const merged = mergeOrders(orders, [order('d', 200, [])], NOW);
    expect(merged.map((o) => o.id)).toEqual(['a', 'b', 'c']);
  });
});
