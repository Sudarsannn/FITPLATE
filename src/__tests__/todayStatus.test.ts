import { describe, expect, it } from '@jest/globals';

import { statusPoints, type StatusInput } from '../services/todayStatus';

const base: StatusInput = { hour: 18, waterGlasses: 2, waterTarget: 8, waterQuiet: false, mealsLogged: 0, kcalIn: 0, kcalTarget: 2000, proteinG: 10, proteinTarget: 70, leftoversDue: [], lowStock: [], workoutMinToday: 0, syncStale: false };

describe('today status card (section 6)', () => {
  it('gives at most five plain points, urgent first', () => {
    const r = statusPoints({ ...base, leftoversDue: ['Dal'], lowStock: ['Milk'], syncStale: true });
    expect(r.length).toBe(5);
    expect(r[0].id).toBe('leftovers');
  });
  it('stays quiet about water for doctor-led conditions and early in the day', () => {
    expect(statusPoints({ ...base, waterQuiet: true }).some((p) => p.id === 'water')).toBe(false);
    expect(statusPoints({ ...base, hour: 9 }).some((p) => p.id === 'water')).toBe(false);
  });
  it('is empty when everything is fine', () => {
    expect(statusPoints({ ...base, waterGlasses: 8, mealsLogged: 3, proteinG: 70, workoutMinToday: 30 })).toEqual([]);
  });
});
