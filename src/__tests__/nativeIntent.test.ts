import { describe, expect, it } from '@jest/globals';

import { redirectSystemPath } from '../app/+native-intent';

describe('redirectSystemPath', () => {
  it('keeps the current screen for the Google sign-in return link', () => {
    expect(redirectSystemPath({ path: 'com.fitplate.app:/oauthredirect?code=abc&state=x', initial: false })).toBeNull();
    expect(redirectSystemPath({ path: 'com.googleusercontent.apps.123-abc:/oauthredirect?code=a', initial: false })).toBeNull();
  });
  it('opens the start screen if the app was started by that link', () => {
    expect(redirectSystemPath({ path: 'com.fitplate.app:/oauthredirect?code=abc', initial: true })).toBe('/');
  });
  it('leaves other links alone', () => {
    expect(redirectSystemPath({ path: '/recipe/dish-001', initial: false })).toBe('/recipe/dish-001');
  });
});
