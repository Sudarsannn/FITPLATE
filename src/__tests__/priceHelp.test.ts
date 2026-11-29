import { describe, expect, it } from '@jest/globals';

import { cheaperSwaps, priceAlerts } from '../services/priceHelp';

const ing = (id: string, name: string, history: number[], o: Record<string, unknown> = {}) =>
  ({
    id,
    name,
    standardUnit: 'kg',
    seasonal: false,
    substitutes: [],
    price: { currentEstimate: { min: 0, max: 0, avg: history[history.length - 1] }, trend: 'unknown', stale: false, priceHistory: history.map((avg, i) => ({ date: `2026-11-0${i + 1}`, avg, min: avg, max: avg })) },
    ...o,
  }) as never;

describe('price help', () => {
  const tomato = ing('t', 'Tomato', [40, 40, 30]);
  const onion = ing('o', 'Onion', [30, 30, 31]);
  it('lists only cheaper-than-usual items once each', () => {
    const lookup = (id: string) => ({ t: tomato, o: onion })[id as 't' | 'o'];
    const r = priceAlerts(['t', 'o', 't', null], lookup);
    expect(r.map((a) => a.id)).toEqual(['t']);
  });
  it('suggests a cheaper researched substitute only for a dearer item', () => {
    const cashew = ing('c', 'Cashews', [900, 900, 1000], { substitutes: ['Melon seeds (magaz) or walnuts'] });
    const walnut = ing('w', 'Walnuts', [600, 600, 600]);
    const r = cheaperSwaps(cashew, [cashew, walnut]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ to: 'Walnuts', saveInr: 400 });
    expect(cheaperSwaps(walnut, [cashew, walnut])).toEqual([]);
  });
});
