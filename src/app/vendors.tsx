import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Notice, Radio, SampleBanner, ScreenTop, Section, k } from '../components/vendors/kit';
import { useStore } from '../lib/store';
import { useVendors } from '../lib/useVendors';
import type { VendorId } from '../models/prefs';
import { CHECKOUT_LIVE, VENDOR_VISIBLE } from '../services/vendors/config';
import { hostedAuthUrl, hostedFinish, hostedLogin } from '../services/vendors/liveSwiggy';
import { colors } from '../theme';

const VENDORS: { id: VendorId; label: string; note: string }[] = [
  { id: 'instamart', label: 'Swiggy Instamart', note: 'Cart and checkout inside FitPlate' },
  { id: 'zepto', label: 'Zepto', note: 'Opens Zepto on the item, you add it there' },
  { id: 'blinkit', label: 'Blinkit', note: 'Opens Blinkit on the item, you add it there' },
];

/**
 * Shopping & vendors (priority plan P3). Sample or live Swiggy, connection
 * state, whether real orders are switched on, the preferred shop and the
 * order-history consent. Live is only offered where the local FitPlate
 * server is set up; everyone else stays on sample data.
 */
export default function VendorsScreen() {
  const { settings, updateSettings } = useStore();
  const { mode, liveAvailable, im, food, server, ordersLive } = useVendors();
  const [conn, setConn] = useState<{ im: boolean; food: boolean } | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    Promise.all([im.status(), food.status()])
      .then(([a, b]) => alive && setConn({ im: a.connected, food: b.connected }))
      .catch(() => alive && setConn({ im: false, food: false }));
    return () => {
      alive = false;
    };
  }, [im, food, tick]);

  // Hosted server: Swiggy's return page (localhost) can't load here, so the address is pasted back.
  const [pasting, setPasting] = useState<'im' | 'food' | null>(null);
  const [pasted, setPasted] = useState('');
  const [pasteMsg, setPasteMsg] = useState<string | null>(null);

  const connectHosted = async (which: 'im' | 'food') => {
    setPasteMsg(null);
    try {
      const r = await hostedAuthUrl(which);
      if (r.connected) return setTick((t) => t + 1);
      if (r.authUrl) {
        setPasting(which);
        setPasted('');
        if (Platform.OS === 'web') window.open(r.authUrl, '_blank');
        else await WebBrowser.openBrowserAsync(r.authUrl);
      }
    } catch (e) {
      setPasteMsg(e instanceof Error ? e.message : 'Couldn’t start the Swiggy sign-in.');
    }
  };

  const finishHosted = async () => {
    if (!pasting) return;
    try {
      await hostedFinish(pasting, pasted);
      setPasting(null);
      setPasteMsg(null);
      setTick((t) => t + 1);
    } catch (e) {
      setPasteMsg(e instanceof Error ? e.message : 'Swiggy didn’t accept that.');
    }
  };

  const connect = async (which: 'im' | 'food') => {
    if (hostedLogin()) return connectHosted(which);
    const back = Platform.OS === 'web' ? window.location.href : Linking.createURL('/vendors');
    const url = (which === 'im' ? im : food).connectUrl(back);
    if (!url) return;
    if (Platform.OS === 'web') {
      window.location.href = url;
      return;
    }
    await WebBrowser.openAuthSessionAsync(url, back);
    setTick((t) => t + 1);
  };

  const disconnect = async () => {
    await im.disconnect();
    setTick((t) => t + 1);
  };

  const setLive = (on: boolean) => updateSettings({ featureToggles: { ...settings.featureToggles, swiggyLive: on } });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenTop title="Shopping & vendors" fallback="/(tabs)/me" />
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60 }}>
        {mode === 'sample' ? <SampleBanner /> : null}

        <Section title="Swiggy">
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={k.strong}>Use real Swiggy</Text>
              <Text style={k.muted}>{liveAvailable ? (hostedLogin() ? 'Uses the FitPlate server online.' : 'Needs the FitPlate server running on this computer.') : 'Only on the computer that runs the FitPlate server. Everyone else uses sample data.'}</Text>
            </View>
            <Switch value={mode === 'live'} onValueChange={setLive} disabled={!liveAvailable} accessibilityLabel="Use real Swiggy" />
          </View>
          {mode === 'live' ? (
            <>
              <Notice tone={server?.running ? 'ok' : server ? 'bad' : 'info'}>
                {server == null ? 'Checking the FitPlate server…' : server.running ? 'FitPlate server is running.' : (hostedLogin() ? 'Can’t reach the FitPlate server. Check your internet connection.' : 'Can’t reach the FitPlate server. Start it with “npm run server”.')}
              </Notice>
              <View style={{ marginTop: 10, gap: 8 }}>
                <ConnectRow label="Instamart" connected={conn?.im} onConnect={() => connect('im')} />
                <ConnectRow label="Swiggy Food" connected={conn?.food} onConnect={() => connect('food')} />
                {pasting ? (
                  <View style={{ gap: 8 }}>
                    <Text style={k.muted}>
                      Sign in on Swiggy in the page that just opened. It ends on a page that won&apos;t load (localhost). Copy that page&apos;s whole address and paste it here.
                    </Text>
                    <TextInput
                      value={pasted}
                      onChangeText={setPasted}
                      placeholder="http://localhost:8787/callback?code=…"
                      placeholderTextColor={colors.faint}
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={{ color: colors.text, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12 }}
                      accessibilityLabel="Swiggy return address"
                    />
                    <Pressable onPress={finishHosted} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.accent }}>
                      <Text style={{ color: '#06210F', fontWeight: '900' }}>Finish connecting</Text>
                    </Pressable>
                  </View>
                ) : null}
                {pasteMsg ? <Notice tone="warn">{pasteMsg}</Notice> : null}
                {conn?.im || conn?.food ? (
                  <Pressable onPress={disconnect} accessibilityRole="button">
                    <Text style={{ color: colors.bad, fontWeight: '800', marginTop: 4 }}>Disconnect Swiggy</Text>
                  </Pressable>
                ) : null}
              </View>
            </>
          ) : null}
        </Section>

        <Section title="Real orders">
          <Text style={k.body}>{ordersLive ? 'On. Placing an order is real and charges you on Swiggy.' : 'Off. You can build carts and see bills, but “Place order” stays locked.'}</Text>
          <Text style={[k.muted, { marginTop: 6 }]}>
            Turned on only when the app setting and the server setting are both on ({CHECKOUT_LIVE ? 'app on' : 'app off'}
            {mode === 'live' && server ? `, server ${server.checkoutLive ? 'on' : 'off'}` : ''}). FitPlate never sees your card or UPI details: you pay in Swiggy or your UPI app.
          </Text>
        </Section>

        <Section title="Preferred shop">
          {VENDORS.filter((v) => VENDOR_VISIBLE[v.id]).map((v) => (
            <Pressable key={v.id} onPress={() => updateSettings({ preferredVendor: settings.preferredVendor === v.id ? null : v.id })} accessibilityRole="radio" accessibilityState={{ checked: settings.preferredVendor === v.id }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
              <Radio on={settings.preferredVendor === v.id} />
              <View style={{ flex: 1 }}>
                <Text style={k.strong}>{v.label}</Text>
                <Text style={k.muted}>{v.note}</Text>
              </View>
            </Pressable>
          ))}
          <Text style={[k.muted, { marginTop: 6 }]}>Zomato is parked until it offers an official way in. Food orders go through Swiggy.</Text>
          <Pressable onPress={() => router.push('/groceries')} accessibilityRole="link" style={{ marginTop: 10 }}>
            <Text style={{ color: colors.accent, fontWeight: '800' }}>Connect Blinkit orders (My groceries)</Text>
          </Pressable>
        </Section>

        <Section title="Swiggy order history">
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={k.strong}>Show what I could have cooked</Text>
              <Text style={k.muted}>Reads your recent Swiggy Food orders on this device only to compare them with cooking. Nothing from Swiggy is saved.</Text>
            </View>
            <Switch value={settings.swiggyOrderInsights} onValueChange={(v) => updateSettings({ swiggyOrderInsights: v })} accessibilityLabel="Show what I could have cooked" />
          </View>
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

function ConnectRow({ label, connected, onConnect }: { label: string; connected: boolean | undefined; onConnect: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={k.body}>
        {label}: {connected == null ? '…' : connected ? 'connected' : 'not connected'}
      </Text>
      {connected === false ? (
        <Pressable onPress={onConnect} accessibilityRole="button" style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.accent }}>
          <Text style={{ color: '#06210F', fontWeight: '900' }}>Connect</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
