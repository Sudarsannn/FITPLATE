# FitPlate build, Supervisor review fixes (30 Nov 2026)

Supervisor review read: FitPlate_Review_2026-11-30.md (newest of the review files in /mnt/project-files/reviews/, 4+ files listed; it is from today). Its FIX 1 and FIX 2 are done below. FIX 3 (read the newest review): done now. The 24 and 27 Nov items were already covered by earlier builds or are listed in the review's own tables; not re-audited here.

## FIX 1: Swiggy logins per user (server/swiggy/worker.js)
- Every `/api/swiggy/*` route now needs a Firebase ID token (same `verifyFirebaseToken` as the AI routes). Bad or missing token: 401. `FIREBASE_PROJECT_ID` not set on the Worker: 503 with a clear message.
- The Swiggy login, tool cache and pending sign-in are stored under a hash of the user's Firebase uid, so two users never share or replace each other's login, addresses or orders. A pasted sign-in address only completes for the user who started it. Logout removes only the caller's keys.
- App (liveSwiggy.ts): sends the ID token with the app key on the hosted server; Delete my data and Delete my account also log the user out of Swiggy on the server (`swiggyLogoutAll`). Guests see "Sign in with Google to connect Swiggy" instead of the Connect button when the server is hosted.
- Tests: src/__tests__/swiggy/perUser.test.ts (401 without token, 503 without project id, two uids separate, logout only touches the caller).
- Not changed: the Mac server `npm run server` (single user, your own computer, no key).

## FIX 2: Blinkit login (src/services/vendors/blinkit.ts, store, storage)
- Export my data no longer includes any `fitplate.blinkit.*` key, and says "Store connections (Swiggy, Blinkit) are not included in this file."
- Blinkit is signed out on Sign out, Delete my data and Delete my account.
- Test: src/__tests__/blinkitPrivacy.test.ts.
- NOT done: moving the session to expo-secure-store. It is a native module, so an over-the-air update that imports it would crash on today's installed build. Decision for Sudarsan: add it with the next planned rebuild.

## USER ACTIONS
1. Make sure the Worker variable `FIREBASE_PROJECT_ID` is set (AI needs it too), then redeploy the Worker. Until then, Swiggy on the hosted Worker answers 503.
2. After redeploy, each person connects Swiggy once under their own Google sign-in. Your existing shared login is not carried over: reconnect once.
3. `eas update --channel preview --environment preview` for the app side. No rebuild needed for this fix.
4. Decide on expo-secure-store for Blinkit at the next rebuild.
