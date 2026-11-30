# FitPlate build, on-demand review list (30 Nov 2026)

Supervisor review read: none newer than the last build file.

## 1. Built
- Setup: Swiggy connects inside setup like Blinkit (one sign-in, both Swiggy services chained); Zepto removed from setup. Swiggy and Blinkit connections also live in App settings.
- Loading: futuristic personalising screen (counter-rotating gradient rings, sparks, breathing core).
- Analyse my Swiggy Checkout: per-item cook or order, AI recipe when missing, quantity, Meal prep tick (1-3 meals x people), ingredients page with two filters and checkboxes, start cooking / buy offline / buy online, greyed Start cooking when unchecked items make the dish impossible, online-only and offline-checklist paths, cooking summary page (/cook-summary, no checkboxes), no repeated questions.
- Every page transition starts at the top (useScrollTop plus the layout transition).
- Swiggy "slow down": client queue, spacing, retries with back-off, short cache; server rate-limit regex widened. Real schemas used for cart, checkout and tracking.
- Floating ETA bar for online orders (OrderEtaBar); hidden when everything is cooked.
- Profile: one Profile panel (/profile-edit); the round DP opens /account (name, DOB optional, email, phone optional, photo).
- Sign out and Delete account return to /welcome (login with animated background). Delete shows "Your account is deleted successfully"; Clear my data has its own toast; sign out shows none.
- Home: Today renamed Home (home icon); water tile between macro and micro tiles; Swiggy checkout and AI dish tiles unchanged; top refresh icon removed, labelled "Refresh your inventory" tile; ingredients and notices sit right under the action tiles.

## 2. Approximations (not done exactly)
- Login background is NOT real video. Wikimedia Commons rate-limited the cloud IP (429) on every download and other media hosts are blocked, so I could not fetch and verify a faceless wok-toss or workout clip. Closest version: a light animated scene (slow-motion pan tossing vegetables, then a barbell press, 12 s loop, no faces, no video decoding, fine for 4 GB). To use real footage later, drop a short compressed faceless clip at assets/videos/login.mp4 (VideoBackground in ui.tsx is still there). A CC0 candidate is "Vidéo de wok (Sunsep, Beynost).webm" on Commons.
- Swiggy Food order ETA is a rough 35 minute estimate, not live. Instamart ETA is polled live.
- Zepto has no API: link-out only.
- Not tested live: Swiggy sign-in, the chained second authorisation, the new analyse flow on a device. Web export and unit tests pass.

## 3. AI engine advice (Gemini feels slow)
Where it runs now: server/ai/handler.js calls Gemini flash models through the Cloudflare Worker, with an auto-discovered model fallback chain.
- Recommended: a fast hosted open model, not a laptop. A laptop model only works while the laptop is on and the phone is on the same network, and a 7-8B model on a laptop is usually slower than Gemini flash.
- Best free options: Groq (Llama 3.3 70B / 3.1 8B; very fast, free tier around 30 requests/min and roughly 6-14k requests/day depending on model, generous tokens); Cloudflare Workers AI (same account as the Worker, free daily neuron allowance, Llama 3.x, no extra key); OpenRouter free models (rate-limited, variable speed). Limits change, check each dashboard.
- Pick: Groq Llama 3.3 70B first (JSON mode, fast), Gemini kept as fallback.
- What switching takes: in handler.js add a callGroq beside callGemini (OpenAI-style POST to https://api.groq.com/openai/v1/chat/completions with response_format json_object), choose it when GROQ_API_KEY is set, fall back to Gemini on error. Add the key as a Worker variable and redeploy. The app's client (src/services/ai/client.ts) needs no change. Web-search grounding is Gemini-only, so dish research stays on Gemini.
- Decision for you: say "switch AI to Groq" and I will build it (you create a free Groq key).

## 4. USER ACTIONS
1. Redeploy the Worker (and restart `npm run server` on the Mac) for the Swiggy changes.
2. `eas update --channel preview --environment preview` for everything else.
3. Rebuild the APK/iOS once: new native modules (react-native-webview, expo-splash-screen, expo-camera, expo-image-picker) and the inline-requires setting.
4. Decide the AI engine (section 3) and whether to supply real login footage.
5. Check that the Swiggy second authorisation does not ask for a second OTP.

## Addendum: Groq switch (30 Nov)
AI now Groq first (GROQ_API_KEY), Gemini fallback; steps in docs/AI_DISHES.md. Worker redeploy only, no rebuild.
