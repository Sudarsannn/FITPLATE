# Live Swiggy without the Mac (Cloudflare, free)

The Swiggy server now also runs inside the FitPlate Cloudflare Worker
(`server/swiggy/worker.js`, routes `/api/health` and `/api/swiggy/*`, the same
ones the Mac server has). It is always on, so the phone app can use live Swiggy
(Instamart and Food) whenever it is open. The Mac server still works as before.

Zepto needs no server: FitPlate opens Zepto's own search or product pages.

Cost: free. Workers free plan (100,000 requests a day) and Workers KV free plan
(100,000 reads and 1,000 writes a day). FitPlate uses a handful per order.

## What Claude did

- Ported the Swiggy login and tool calls to the Worker. The Swiggy login is
  kept in Workers KV (binding `SWIGGY`), so it survives between requests.
- Same safety rules as the Mac server: every request needs the access key, only
  FitPlate's tools are allowed, real orders stay off unless `CHECKOUT_LIVE=true`.
- Tested the full login and a tool call against a stand-in MCP server with
  OAuth. Not yet tested against Swiggy itself (Claude's machine can't reach
  mcp.swiggy.com), so the first real test is on your phone.

## What you do (once)

1. **Cloudflare dashboard** > Storage & Databases > **Workers KV** > Create
   namespace, name `fitplate-swiggy`. Copy its **ID** and send it to Claude
   (Claude adds it to `wrangler.jsonc`; the site redeploys by itself).
2. Workers & Pages > **fitplate** > Settings > Variables and Secrets > Add:
   type **Secret**, name `FITPLATE_ACCESS_KEY`, value a long random password
   (Mac: `openssl rand -hex 24`). Save. Keep a copy for step 4.
   Do NOT add it to the build variables: the website stays in sample mode.
3. Check: open https://fitplate.sudarsanmohanchander.workers.dev/api/health .
   It should say `"ok":true`.
4. **expo.dev** > FitPlate > Environment variables > **preview**:
   - `EXPO_PUBLIC_FITPLATE_API_URL` = `https://fitplate.sudarsanmohanchander.workers.dev` (Plain text)
   - `EXPO_PUBLIC_FITPLATE_API_KEY` = the same password as step 2 (Sensitive)
   Don't run `eas env:push` again afterwards: it would copy your Mac's
   `localhost` address back over these.
5. Rebuild the APK on the Mac: `git pull`, `npm install`,
   `eas build -p android --profile preview`, install over the old app.
6. In the app: Profile > Shopping & vendors > turn on **Use real Swiggy** >
   **Connect**. Log in to Swiggy with your phone number and OTP. Swiggy then
   opens a `localhost…/callback?code=…` page that won't load: copy that whole
   address, paste it into FitPlate, tap **Finish connecting**. Do it once for
   Instamart and once for Food. The login stays on Cloudflare after that.

Real orders stay off. To allow them later: add a text variable
`CHECKOUT_LIVE` = `true` on the Worker (step 2's page).

## Limits

- One Swiggy login per signed-in user (Firebase token required, FIREBASE_PROJECT_ID must be set), so keep the key private (it is
  only inside your APK).
- The Cloudflare free plan gives each request 10 ms of processing time. Normal
  requests are well under that; if a very large menu ever fails with a
  "CPU limit" error, tell Claude.
