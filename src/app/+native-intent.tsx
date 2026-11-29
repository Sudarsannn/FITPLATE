/**
 * Google sign-in returns to the app on a link such as
 * com.fitplate.app:/oauthredirect?code=... (Android) or
 * com.googleusercontent.apps.<id>:/oauthredirect (iPhone). expo-auth-session
 * reads that link itself; Expo Router must not treat it as a page, or the
 * sign-in screen is replaced by "That page is not here" and sign-in never finishes.
 */
export function isOAuthRedirect(path: string): boolean {
  return /oauth2?redirect/i.test(path);
}

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  if (!isOAuthRedirect(path)) return path;
  // App already open: stay on the current screen and let the auth session finish.
  // App cold-started by the redirect (rare): open the start screen.
  return initial ? '/' : null;
}
