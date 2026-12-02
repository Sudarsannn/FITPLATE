import { describe, expect, it } from '@jest/globals';

import { snoozeKey } from '../services/snooze';

describe('snoozeKey', () => {
  it('is a local date and later dates sort after earlier ones', () => {
    expect(snoozeKey(0)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(snoozeKey(7) > snoozeKey(0)).toBe(true);
    expect(snoozeKey(1) > snoozeKey(0)).toBe(true);
  });
});
