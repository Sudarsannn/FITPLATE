/** Screens a signed-out visitor may open: the login page and the pages it links to. */
const OPEN_SEGMENTS = ['welcome', 'your-data', 'photo-credits', '+not-found'];

/**
 * After sign out nobody is signed in and nobody chose guest, so the only screen that makes sense is the
 * login page (/welcome). Takes the route segments, not the path: the Today tab and the entry page both
 * have the path "/", so the path cannot tell them apart. The entry page has no segments (it decides by itself).
 */
export function shouldReturnToLogin(user: { guest: boolean } | null, ready: boolean, segments: readonly string[]): boolean {
  return user === null && ready && segments.length > 0 && !OPEN_SEGMENTS.includes(segments[0]);
}
