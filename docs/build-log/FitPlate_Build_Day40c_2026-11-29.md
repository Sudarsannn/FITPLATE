# FitPlate on-demand build: App Review Changes PDF (29 Nov 2026)

Branch claude/project-thread-wchnlm. Last code commit before this file: 99ef238.

## 1. What was done, by PDF section

- 1.1 Swiggy basket and address bug: DONE in code, NOT verified live. The cloud container cannot reach Swiggy.
  - Likely cause (a hypothesis): the app sent `addressId` and cart items as `{skuId, quantity}`, but Swiggy's tool schema expects different names (probably `selectedAddressId` and `spinId`). Swiggy then dropped or rejected the required fields. Addresses showed as "Address 1" because the app did not recognise Swiggy's address field names.
  - Fix: `server/lib/tools.cjs` adaptArgs now matches argument names by synonym and by substring, converts numeric ids to strings, and renames cart item fields. `normalize.ts toAddress` reads many address shapes and builds a real label. Tests cover real-looking schemas.
  - To confirm: run `npm run swiggy:tools` (or open the Worker's `/api/swiggy/im/tools`) and send me the output, plus the exact error text if the basket still fails.
- 1.2 / 1.3 Sign out goes to the login page: done earlier (AuthGuard).
- 8 Cart to cook to buy flow: DONE. One step per screen with progress dots and slide transitions (`src/app/cart-flow.tsx`, `FlowStep.tsx`).
- 2 Setup rebuilt: DONE. Welcome page, multi-select main goals, typed goal (answered from known goals, or logged as a feature request), special-features page, store connect page, "personalising" screen.
- 4 Store connections: CLOSEST VERSION. Swiggy sign-in happens inside the app in a WebView where the person enters phone and OTP on Swiggy's own page; the app catches the redirect. Blinkit is already phone + OTP in the app. Zepto has no API, so it cannot connect.
- 5 Past-order sync: Instamart and Blinkit supported. Zepto not possible.
- 3 Profile edit sections: DONE (Targets and health limits, Cooking and reminders, Store connections).
- 6 Today page: DONE (spinning sync button, rotating picks, status card).
- 7 AI speed and gaps: see section 3 below. Advice only, nothing built beyond the typed-goal request path.
- 1.4 Start-up speed: PARTIAL. Added a "Getting things ready" loader and the splash screen plugin so the first frame is not blank. No deeper bundle or data-load profiling was done.
- 9 Animated transitions: PARTIAL. Setup, cart flow and the personalising screen are animated. A sweep of every remaining screen (profile edit screens, settings, older screens) is not done.

## 2. Rebuild versus over-the-air update

- Needs a NEW Android APK and iOS rebuild: react-native-webview (in-app Swiggy sign-in), expo-splash-screen, expo-camera (from earlier days).
- Over the air (EAS Update, `eas update --channel preview --environment preview`): everything else, including the server mapping fix in the app code. The Worker/server change needs a redeploy of the Worker (or restarting `npm run server`).
- The in-app Swiggy sign-in will not appear on an APK built before react-native-webview was added.

## 3. AI notes (section 7)

- Speed: the quickest win is a smaller hosted model for dish drafts (a Haiku-class model) and streaming the result. A local always-on model on your Mac would be free per call but only works while the Mac is on and on your network, and takes real setup. Recommendation: hosted small model first.
- Where else AI could fill gaps: dishes the research has not covered, ingredient swaps for allergies, plain-words explanations of nutrient charts, workout alternatives for injuries, answering typed goals, and meal ideas from the pantry. All would need the same safeguards as AI dishes (token check, daily caps, hidden under allergy filters).

## USER ACTIONS / DECISIONS

1. Run the live Swiggy check (command above) and send me the output or the exact error.
2. Decide: hosted small model for AI speed, or local model.
3. Accept that Zepto cannot connect (no public API), or ask me for a link-out only option.
4. Swiggy's login redirect points at localhost, so the in-app sign-in relies on catching that redirect. Confirm it works on your phone after the new APK.
5. Build a new APK and rebuild iOS to get the WebView sign-in and splash screen.
6. Say whether feature requests typed in setup should be visible to you in a list (currently logged in the profile only).

## 4. Update after Sudarsan's real tool list (swiggy-tools.json, 29 Nov)

Checked every call against Swiggy's real schemas. Fixed:
- update_cart needs `selectedAddressId` and items `{spinId (required), skuId (optional), quantity}`. The app was sending the SKU id where the SPIN id belongs; products now carry the SPIN id first.
- Instamart has NO coupon tools and NO order-details tool. Coupons now return empty and apply-coupon says it is unavailable; past orders without items stay as they are.
- check_payment_status and confirm_order need `paasId` (from checkout); track uses get_delivery_status with the address, since track_order needs coordinates. Both are remembered per order for this session only.
- Food: search_menu `vegFilter` is a number (1 or 0); get_food_orders needs an address (first saved one is used).
- One "Swiggy" connection: after the first sign-in the second service authorises automatically in the same in-app page. Swiggy issues one login per service, so this relies on the page keeping its Swiggy session. If Swiggy asks for the OTP again, that cannot be avoided from the app. Untested live.
- Rebuild needed? No for these (over the air + Worker redeploy). The in-app sign-in itself still needs the new APK.

## 5. Start-up speed and transitions (follow-up, 29 Nov)

- Start-up: `metro.config.js` turns on inline requires, so each module (and its big research JSON) is evaluated on first use, not all at launch. The AI-dish load and the server research check now wait until the first screen has finished drawing (InteractionManager).
- Measured (web build, Chromium with the CPU slowed 4x, median of 5, time until the login page shows text): 1567 ms before, 1486 ms after, about 5% faster. Phones were NOT measured. The real cost is the 9.2 MB of research JSON bundled into the app and read at start; most screens use it straight away, so deferring it needs the data split into lazy chunks. That is a larger change, not done, and the gain would only show on a phone.
- Transitions: every screen now slides in from the right by default (before, unlisted screens faded up from the bottom), and every screen's content fades in through one layout wrapper in `src/app/_layout.tsx`. The log sheet, cook mode and workout keep their own bottom slide.
- Rebuild? Inline requires needs a NEW build to take effect (it is a bundler setting, so over-the-air updates also pick it up). Transitions work over the air.
