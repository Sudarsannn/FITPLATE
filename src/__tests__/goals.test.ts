import { describe, expect, it } from '@jest/globals';

import { answerCustomGoal, kcalShift, primaryGoal, proteinPerKg } from '../services/goals';

const shifts = { lose: -500, maintain: 0, gain: 400, muscle: 250 };
const per = { lose: 0.83, maintain: 0.83, gain: 1.0, muscle: 1.6 };

describe('combined goals (2.2)', () => {
  it('losing weight and building muscle is a gentle deficit with muscle protein', () => {
    expect(kcalShift(['lose', 'muscle'], shifts, 'maintain')).toBe(-120);
    expect(proteinPerKg(['lose', 'muscle'], per, 'maintain')).toBe(1.6);
  });
  it('a single goal behaves as before, and lose plus gain cancel', () => {
    expect(kcalShift(['lose'], shifts, 'maintain')).toBe(-500);
    expect(kcalShift(['lose', 'gain'], shifts, 'maintain')).toBe(0);
    expect(kcalShift([], shifts, 'gain')).toBe(400);
    expect(primaryGoal(['muscle', 'lose'], 'maintain')).toBe('lose');
  });
  it('answers a typed goal visibly', () => {
    expect(answerCustomGoal('I want to sleep better').goal).toBe('better-sleep');
    const other = answerCustomGoal('train for a marathon in Antarctica');
    expect(other.goal).toBeNull();
    expect(other.reply).toContain('request');
  });
});
