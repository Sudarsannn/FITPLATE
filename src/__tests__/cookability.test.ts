import { describe, expect, it } from '@jest/globals';

import type { Dish } from '../models/research';
import { assessMissing } from '../services/cookability';

const dish = {
  ingredients: [
    { ingredientId: null, name: 'Basmati rice', quantity: 200, unit: 'g', householdMeasure: null },
    { ingredientId: null, name: 'Coriander leaves', quantity: 10, unit: 'g', householdMeasure: null },
    { ingredientId: null, name: 'Chicken', quantity: 300, unit: 'g', householdMeasure: null },
  ],
} as unknown as Pick<Dish, 'ingredients'>;

describe('assessMissing', () => {
  it('allows skipping garnish and says what is lost', () => {
    const a = assessMissing(dish, new Set(['name:coriander leaves']));
    expect(a.canCook).toBe(true);
    expect(a.skips[0].name).toBe('Coriander leaves');
  });
  it('blocks when a core ingredient with no replacement is missing', () => {
    const a = assessMissing(dish, new Set(['name:basmati rice']));
    expect(a.canCook).toBe(false);
    expect(a.blockers).toEqual(['Basmati rice']);
  });
  it('is fine when nothing is missing', () => {
    expect(assessMissing(dish, new Set()).canCook).toBe(true);
  });
});
