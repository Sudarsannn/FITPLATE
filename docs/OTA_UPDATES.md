# Over-the-air updates (EAS Update, free)

Small changes (screens, text, logic: anything in JavaScript) reach the Android
APK without downloading a new APK. The app checks for an update each time it
starts, downloads it in the background, and uses it **the next time you open
it** (close FitPlate fully and open it again).

## Cost check

EAS Update is on Expo's free plan (about 1,000 monthly active users at the time
of writing; check expo.dev/pricing). One phone is far inside that. No card
needed. If Expo ever asks for one, stop and tell Claude.

## Once: the build that turns it on

The app must be built once with updates switched on (already in the repo:
`expo-updates`, `runtimeVersion: fingerprint`, channel `preview` in eas.json).

```bash
git pull
npm install
eas build -p android --profile preview   # answer "n" to the emulator question
```

Install that APK over the old one (your data stays).

## Every later change: publish an update (no new APK)

On the Mac, in the Fitplate folder:

```bash
git pull
npm install
eas update --channel preview --environment preview --message "what changed"
```

Then open FitPlate on the Oppo, close it fully (swipe it away), and open it
again. The change is there.

`--environment preview` matters: it uses the same Expo settings (Swiggy server,
Google keys) as the APK. Without it, the update would use your Mac's `.env`.

## When a new APK is still needed

"fingerprint" means an update only goes to an installed app whose native parts
match. If a change adds a native package (for example a new `expo-...` module) or
changes the app icon, permissions or app config, the update is **not delivered**
to the old APK (nothing breaks; the phone just keeps the old version). Then
build a new APK once (the build commands above) and go back to `eas update`
after that.

Not sure? Run `eas update` anyway. In expo.dev > your project > Updates, the
update shows its runtime version. If it differs from the build's runtime
version (Builds page), a rebuild is needed.

## iPhone

The iPhone app built with `npx expo run:ios` is not connected to a channel, so
it does not receive these updates. It keeps working as before; rebuild it as
usual.
