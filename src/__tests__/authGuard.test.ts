import { describe, expect, it } from '@jest/globals';

import { shouldReturnToLogin } from '../services/authGuard';

describe('auth guard', () => {
  it('sends a signed-out visitor to the login page from anywhere else, including the Today tab', () => {
    expect(shouldReturnToLogin(null, true, ['profile'])).toBe(true);
    expect(shouldReturnToLogin(null, true, ['(tabs)'])).toBe(true);
    expect(shouldReturnToLogin(null, true, ['(tabs)', 'me'])).toBe(true);
  });
  it('leaves the login page and what it links to, signed-in users, guests and loading alone', () => {
    expect(shouldReturnToLogin(null, true, ['welcome'])).toBe(false);
    expect(shouldReturnToLogin(null, true, ['your-data'])).toBe(false);
    expect(shouldReturnToLogin(null, true, [])).toBe(false);
    expect(shouldReturnToLogin({ guest: false }, true, ['profile'])).toBe(false);
    expect(shouldReturnToLogin({ guest: true }, true, ['profile'])).toBe(false);
    expect(shouldReturnToLogin(null, false, ['profile'])).toBe(false);
  });
});
