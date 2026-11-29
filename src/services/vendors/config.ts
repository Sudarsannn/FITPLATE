/**
 * Vendor settings (priority plan P3). Public values only; tokens never reach
 * the app (they stay in the local FitPlate server, server/fitplate-server.mjs).
 */

/** The local FitPlate server, e.g. http://localhost:8787. Unset on Netlify, so the website uses sample mode. */
export const FITPLATE_API_URL: string | null = process.env.EXPO_PUBLIC_FITPLATE_API_URL || null;

/**
 * Access key for a hosted FitPlate server (one that is not on this computer). Put it in .env for your own
 * phone build only; anything in EXPO_PUBLIC_ ships inside the app, so never set it on the public website.
 */
export const FITPLATE_API_KEY: string | null = process.env.EXPO_PUBLIC_FITPLATE_API_KEY || null;

/**
 * Real Swiggy orders are off unless this is true AND the local server was
 * started with CHECKOUT_LIVE=true. Off, the flow stops at the confirmation screen.
 */
export const CHECKOUT_LIVE: boolean = process.env.EXPO_PUBLIC_CHECKOUT_LIVE === 'true';

/** Swiggy's minimum Instamart order (PDF section 6). */
export const INSTAMART_MIN_ORDER = 99;

/** Order tracking never polls faster than this. */
export const TRACK_POLL_MS = 15_000;

/** After returning from the UPI app, at most this many payment checks, this far apart. */
export const PAYMENT_CHECKS = 5;
export const PAYMENT_CHECK_GAP_MS = 3000;

/** Vendors shown in the checkout sheet. Blinkit (28 Nov 2026) opens Blinkit's own search per item, like Zepto. */
export const VENDOR_VISIBLE = { instamart: true, zepto: true, blinkit: true } as const;

/**
 * Food and grocery app hook-ups were paused on 22 Oct 2026 and resumed on
 * 24 Oct 2026 at Sudarsan's request. Set true to hide them again (logo
 * placeholders only, nothing calls a vendor).
 */
export const VENDORS_PAUSED = false;
