import { describe, expect, it } from '@jest/globals';

import { dueForSync, fromInstamart, syncPastOrders } from '../services/orderSync';
import { toGroceryOrderLikes } from '../services/vendors/normalize';

describe('order sync (section 5)', () => {
  it('knows when a sync is due', () => {
    const now = 100 * 3_600_000;
    expect(dueForSync('off', undefined, now)).toBe(false);
    expect(dueForSync('daily', undefined, now)).toBe(true);
    expect(dueForSync('daily', now - 10 * 3_600_000, now)).toBe(false);
    expect(dueForSync('twice', now - 13 * 3_600_000, now)).toBe(true);
  });
  it('reads Instamart orders whatever the field names are', () => {
    const r = toGroceryOrderLikes({ orders: [{ order_id: 7, createdAt: '2026-11-20T10:00:00Z', items: [{ productName: 'Tata Salt 1kg', qty: 2, price: 56 }] }] });
    expect(r[0]).toMatchObject({ id: '7', items: [{ name: 'Tata Salt 1kg', quantity: 2, priceInr: 56 }] });
    expect(fromInstamart(r[0]).vendor).toBe('instamart');
  });
  it('one app failing does not stop the other', async () => {
    const ing = [{ id: 'salt', name: 'Salt', standardUnit: 'kg' }] as never;
    const res = await syncPastOrders({
      fetchers: [
        { name: 'Blinkit', run: async () => { throw new Error('blocked'); } },
        { name: 'Instamart', run: async () => [{ id: 'instamart-1', vendor: 'instamart', placedAt: 1, total: 56, items: [{ name: 'Tata Salt', variant: null, priceInr: 56, packs: 1, packQty: 1, packUnit: 'kg', ingredientId: 'salt' }] }] },
      ],
      orders: [], pantry: {}, imported: [], ingredients: ing, aliases: {}, nameOf: () => 'Salt', now: 5,
    });
    expect(res.problems).toEqual(['Blinkit: blocked']);
    expect(res.read).toBe(1);
    expect(res.orders).toHaveLength(1);
  });
});
