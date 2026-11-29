// Dynamic Expo config on top of app.json (priority plan P1-a). Reads only
// public, non-secret values from the environment; never put keys in here.
const { withAndroidManifest, withEntitlementsPlist } = require('expo/config-plugins');

// Expo project (account sudarsans-team). Used by EAS Build and EAS Update.
const EAS_PROJECT_ID = 'c426de0a-1f9f-439e-8a3f-f55e48f43d7b';
const queried = require('./src/config/queriedSchemes.json');

// expo-notifications adds the remote-push entitlement, which a free Apple ID
// (Personal Team) can't sign. FitPlate only uses local reminders, so drop it
// unless FITPLATE_IOS_REMOTE_PUSH=true (paid Apple programme, later).
const withoutRemotePush = (config) =>
  withEntitlementsPlist(config, (mod) => {
    if (process.env.FITPLATE_IOS_REMOTE_PUSH !== 'true') delete mod.modResults['aps-environment'];
    return mod;
  });

// Android release builds block plain http:// by default. Allow it only when the
// Swiggy server URL is http:// (the Mac on home Wi-Fi); https servers need nothing.
const ANDROID_QUERY_SCHEMES = Array.from(new Set([...queried.zepto, ...queried.swiggy, ...queried.upi]));
const withLanServer = (config) =>
  withAndroidManifest(config, (mod) => {
    const url = process.env.EXPO_PUBLIC_FITPLATE_API_URL || '';
    const app = mod.modResults.manifest.application && mod.modResults.manifest.application[0];
    if (app && url.startsWith('http://')) app.$['android:usesCleartextTraffic'] = 'true';
    // Android 11+ hides other apps from canOpenURL unless their schemes are declared (Zepto, Swiggy, UPI apps).
    const m = mod.modResults.manifest;
    const have = new Set(((m.queries && m.queries[0] && m.queries[0].intent) || []).flatMap((i) => (i.data || []).map((d) => d.$['android:scheme'])));
    const add = ANDROID_QUERY_SCHEMES.filter((sc) => !have.has(sc)).map((sc) => ({
      action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
      data: [{ $: { 'android:scheme': sc } }],
    }));
    if (add.length) {
      m.queries = m.queries && m.queries[0] ? m.queries : [{}];
      m.queries[0].intent = [...(m.queries[0].intent || []), ...add];
    }
    return mod;
  });

/** "123-abc.apps.googleusercontent.com" → "com.googleusercontent.apps.123-abc" */
function reversedClientId(id) {
  if (!id) return null;
  return `com.googleusercontent.apps.${id.replace(/\.apps\.googleusercontent\.com$/, '')}`;
}

module.exports = ({ config }) => {
  const iosGoogle = reversedClientId(process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID);
  const androidPackage = (config.android && config.android.package) || 'com.fitplate.app';
  // Android Google sign-in returns to "<package>:/oauthredirect", so the package
  // name is registered as a scheme too (harmless on iOS and web).
  const schemes = ['fitplate', androidPackage, ...(iosGoogle ? [iosGoogle] : [])];
  const querySchemes = Array.from(new Set([...queried.zepto, ...queried.swiggy, ...queried.upi]));

  return withLanServer(withoutRemotePush({
    ...config,
    // The first scheme stays "fitplate" (deep links like fitplate://checkout/return).
    scheme: schemes,
    ios: {
      ...config.ios,
      // A free Apple ID needs a bundle ID nobody else has registered. Change it in .env if Xcode says "not available".
      bundleIdentifier: process.env.FITPLATE_IOS_BUNDLE_ID || 'com.sudarsannn.fitplate',
      infoPlist: {
        ...(config.ios && config.ios.infoPlist),
        LSApplicationQueriesSchemes: querySchemes,
        ITSAppUsesNonExemptEncryption: false,
      },
    },
    plugins: [...(config.plugins || []), 'expo-dev-client'],
    owner: 'sudarsans-team',
    extra: { ...config.extra, eas: { ...(config.extra && config.extra.eas), projectId: EAS_PROJECT_ID } },
    // Over-the-air updates (docs/OTA_UPDATES.md). "fingerprint" means an update only
    // reaches an installed app whose native parts match, so a JS-only change goes
    // over the air and a new native package waits for a rebuild instead of crashing.
    runtimeVersion: { policy: 'fingerprint' },
    updates: { url: `https://u.expo.dev/${EAS_PROJECT_ID}` },
  }));
};
