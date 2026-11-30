import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { SyncButton } from './SyncButton';
import { Chip, GradientButton } from './ui';
import { k, Notice, Section } from './vendors/kit';
import { useOrderSync } from '../lib/useOrderSync';
import { useStore } from '../lib/store';
import { useSwiggyConnect } from '../lib/useSwiggyConnect';
import { useVendors } from '../lib/useVendors';
import { SYNC_LABEL, type SyncMode } from '../services/orderSync';
import { blinkitSendOtp, blinkitSignOut, blinkitStatus, blinkitSupported, blinkitVerifyOtp } from '../services/vendors/blinkit';
import { hostedLogin } from '../services/vendors/liveSwiggy';
import { colors, radius } from '../theme';

const input = { color: colors.text, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 12, marginTop: 8 } as const;

/**
 * Store connections and past-order sync, one panel for setup and Profile. Swiggy Instamart signs in inside the app
 * (phone and OTP on Swiggy's own page, caught by the app); Blinkit is phone and OTP right here; Zepto has no way in.
 */
export function ConnectionsPanel({ showZepto = true }: { showZepto?: boolean }) {
  const { settings, updateSettings, user } = useStore();
  const guest = !user || user.guest;
  const { mode, im, liveAvailable } = useVendors();
  const [imOn, setImOn] = useState<boolean | null>(null);
  const [tick, setTick] = useState(0);
  const [blink, setBlink] = useState<{ connected: boolean; phone: string | null } | null>(null);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const orderSync = useOrderSync();
  const swiggy = useSwiggyConnect('im', im, '/connections', () => setTick((t) => t + 1));
  const syncMode: SyncMode = settings.orderSync?.mode ?? 'off';

  useEffect(() => {
    let alive = true;
    im.status().then((s) => alive && setImOn(s.connected)).catch(() => alive && setImOn(false));
    blinkitStatus().then((s) => alive && setBlink(s)).catch(() => alive && setBlink({ connected: false, phone: null }));
    return () => {
      alive = false;
    };
  }, [im, tick]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      {swiggy.element}
      {msg ? <Notice tone="warn">{msg}</Notice> : null}
      {swiggy.error ? <Notice tone="warn">{swiggy.error}</Notice> : null}

      <Section title="Swiggy (Instamart and Food)">
        {mode === 'sample' && liveAvailable ? (
          <>
            <Text style={k.muted}>Swiggy is switched off in the app.</Text>
            <GradientButton title="Turn on and connect" onPress={() => updateSettings({ featureToggles: { ...settings.featureToggles, swiggyLive: true } })} style={{ marginTop: 10 }} />
          </>
        ) : mode === 'sample' ? (
          <Text style={k.muted}>{liveAvailable ? 'Swiggy is switched off. Turn it back on here.' : 'Live Swiggy needs the FitPlate server, which is not set up on this device yet. You are seeing sample data.'}</Text>
        ) : hostedLogin() && guest ? (
          <Text style={k.muted}>Sign in with Google to connect Swiggy. Each person gets their own Swiggy login, so guests can’t connect.</Text>
        ) : imOn ? (
          <>
            <Text style={k.body}>Connected. FitPlate can fill your Instamart basket and read your past orders. It never pays for you.</Text>
            <GradientButton title="Disconnect" variant="glass" onPress={() => void im.disconnect().then(() => setTick((t) => t + 1))} style={{ marginTop: 10 }} />
          </>
        ) : (
          <>
            <Text style={k.body}>{hostedLogin() ? 'Swiggy asks for your phone number and an OTP in a page inside the app. Then you are connected.' : 'Swiggy opens in your browser for the phone number and OTP.'}</Text>
            <GradientButton title="Connect with phone and OTP" onPress={() => void swiggy.start().catch((e) => setMsg(e instanceof Error ? e.message : 'Could not start.'))} style={{ marginTop: 10 }} />
          </>
        )}
      </Section>

      <Section title="Blinkit">
        {!blinkitSupported() ? (
          <Text style={k.muted}>Blinkit connects in the phone app only.</Text>
        ) : blink?.connected ? (
          <>
            <Text style={k.body}>Connected{blink.phone ? ` as ${blink.phone}` : ''}. FitPlate only reads your past orders.</Text>
            <GradientButton title="Disconnect" variant="glass" onPress={() => void blinkitSignOut().then(() => setTick((t) => t + 1))} style={{ marginTop: 10 }} />
          </>
        ) : !otpSent ? (
          <>
            <TextInput value={phone} onChangeText={setPhone} placeholder="Blinkit phone number" placeholderTextColor={colors.muted} keyboardType="phone-pad" style={input} accessibilityLabel="Blinkit phone number" />
            <GradientButton title={busy ? 'Sending…' : 'Send OTP'} disabled={busy || phone.replace(/\D/g, '').length < 10} onPress={() => void run(async () => { await blinkitSendOtp(phone); setOtpSent(true); })} style={{ marginTop: 10 }} />
          </>
        ) : (
          <>
            <TextInput value={otp} onChangeText={setOtp} placeholder="OTP from the SMS" placeholderTextColor={colors.muted} keyboardType="number-pad" maxLength={8} style={input} accessibilityLabel="Blinkit OTP" />
            <GradientButton title={busy ? 'Checking…' : 'Connect Blinkit'} disabled={busy || otp.trim().length < 4} onPress={() => void run(async () => { await blinkitVerifyOtp(otp); setOtp(''); setOtpSent(false); setTick((t) => t + 1); })} style={{ marginTop: 10 }} />
          </>
        )}
      </Section>

      {showZepto ? (
      <Section title="Zepto">
        <Text style={k.muted}>Zepto has no way for an app to connect, so FitPlate cannot read your Zepto orders. Item links to Zepto still work from your shopping list. Tell us if you would like it later and we will add it when Zepto allows.</Text>
        <GradientButton
          title="Ask for Zepto"
          variant="glass"
          onPress={() => {
            const asked = settings.featureRequests ?? [];
            if (!asked.some((r) => r.source === 'zepto-connect')) updateSettings({ featureRequests: [...asked, { text: 'Connect Zepto and sync past orders', at: Date.now(), source: 'zepto-connect' }] });
            setMsg('Thanks, we have noted it for the next update.');
          }}
          style={{ marginTop: 10 }}
        />
      </Section>
      ) : null}

      <Section title="Sync past orders into your ingredients">
        <Text style={k.muted}>Reads your Instamart and Blinkit orders and adds what you bought to what you have.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          {(Object.keys(SYNC_LABEL) as SyncMode[]).map((m) => (
            <Chip key={m} label={SYNC_LABEL[m]} active={syncMode === m} onPress={() => updateSettings({ orderSync: { mode: m, lastAt: settings.orderSync?.lastAt } })} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 }}>
          <SyncButton busy={orderSync.syncing} onPress={() => void orderSync.sync()} />
          <Text style={[k.muted, { flex: 1 }]}>{orderSync.message ?? (settings.orderSync?.lastAt ? `Last synced ${new Date(settings.orderSync.lastAt).toLocaleString()}` : 'Not synced yet')}</Text>
        </View>
      </Section>
    </View>
  );
}
