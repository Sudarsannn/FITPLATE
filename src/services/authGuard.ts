/**
 * After sign out nobody is signed in and nobody chose guest, so the only screen that makes sense is the
 * login page. Used by the root layout so Sign out can never leave you inside the app as a guest.
 */
export function shouldReturnToLogin(user: { guest: boolean } | null, ready: boolean, pathname: string): boolean {
  return user === null && ready && pathname !== '/';
}
