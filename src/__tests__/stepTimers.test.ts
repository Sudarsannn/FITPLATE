import { describe, expect, it } from '@jest/globals';

import { dueTimers, leftSeconds, pauseTimer, startTimer } from '../services/stepTimers';

describe('step timers (idea 16b)', () => {
  it('runs several at once and counts down from the clock', () => {
    let l = startTimer([], 'a', 'Boil rice', 600, 0);
    l = startTimer(l, 'b', 'Fry onions', 120, 30_000);
    expect(l).toHaveLength(2);
    expect(leftSeconds(l[0], 60_000)).toBe(540);
    expect(leftSeconds(l[1], 60_000)).toBe(90);
  });
  it('pauses and resumes without losing time', () => {
    let l = startTimer([], 'a', 'x', 100, 0);
    l = pauseTimer(l, 'a', 40_000);
    expect(leftSeconds(l[0], 999_000)).toBe(60);
    l = startTimer(l, 'a', 'x', 100, 1_000_000);
    expect(leftSeconds(l[0], 1_010_000)).toBe(50);
  });
  it('reports a timer once it hits zero', () => {
    const l = startTimer([], 'a', 'x', 5, 0);
    expect(dueTimers(l, 4000)).toHaveLength(0);
    expect(dueTimers(l, 5000)).toHaveLength(1);
  });
});
