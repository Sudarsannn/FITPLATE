import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Notice, ScreenTop, Section, k } from '../components/vendors/kit';
import { GradientButton, PressableScale } from '../components/ui';
import { featureFlags } from '../config/featureFlags';
import { getIngredient, ingredientAliases, researchIngredients } from '../data/research';
import { useStore } from '../lib/store';
import { useResearchDishes } from '../lib/useResearch';
import { useVendors } from '../lib/useVendors';
import type { PastFoodOrder } from '../services/vendors/types';
import { basketHealth, freshness, mergeOrders, myPrices, pantryAdds, restockRadar, spendPicture, tagOrders } from '../services/groceries';
import { blinkitFetchOrders, blinkitSendOtp, blinkitSignOut, blinkitStatus, blinkitSupported, blinkitVerifyOtp, BlinkitError } from '../services/vendors/blinkit';
import { blinkitSearchUrl, openExternal } from '../services/vendors/openApp';
import { colors, radius, type } from '../theme';

const nameOf = (id: string) => getIngredient(id)?.name;
const dayLabel = (n: number) => (n < 0 ? 'past its date' : n === 0 ? 'use today' : n === 1 ? 'use by tomorrow' : `${n} days left`);
const dueLabel = (n: number) => (n <= 0 ? 'probably running out now' : n === 1 ? 'probably runs out tomorrow' : `in about ${n} days`);

/**
 * My groceries (28 Nov 2026, flag `groceryOrders`): Blinkit past orders, read
 * on the phone, power six things: auto-pantry, your real prices, the freshness
 * clock, a weekly basket check, the restock radar and this month's spend.
 */
export default function Groceries() {
  const { settings, updateSettings } = useStore();
  const { food } = useVendors();
  const dishes = useResearchDishes();
  const [conn, setConn] = useState<{ connected: boolean; phone: string | null } | null>(null);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'info' | 'warn' | 'bad' | 'ok'; text: string } | null>(null);
  const [foodOrders, setFoodOrders] = useState<PastFoodOrder[]>([]);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    blinkitStatus().then(setConn).catch(() => setConn({ connected: false, phone: null }));
  }, []);

  const consent = settings.swiggyOrderInsights;
  useEffect(() => {
    if (!consent) return;
    let alive = true;
    food.getFoodOrders().then((o) => alive && setFoodOrders(o)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [consent, food]);

  const orders = useMemo(() => settings.groceryOrders ?? [], [settings.groceryOrders]);
  const usedUp = useMemo(() => settings.groceryUsedUp ?? {}, [settings.groceryUsedUp]);
  const fresh = useMemo(() => freshness(orders, getIngredient, usedUp, now), [orders, usedUp, now]);
  const health = useMemo(() => basketHealth(orders, now), [orders, now]);
  const radar = useMemo(() => restockRadar(orders, nameOf, now).filter((r) => r.dueInDays <= 3), [orders, now]);
  const prices = useMemo(() => Object.values(myPrices(orders, getIngredient)), [orders]);
  const spend = useMemo(() => spendPicture(orders, foodOrders, now), [orders, foodOrders, now]);
  const usesOf = (id: string) => dishes.filter((d) => !d.ai && d.ingredients.some((i) => i.ingredientId === id)).slice(0, 3);

  const fail = (e: unknown) => setMsg({ tone: e instanceof BlinkitError && e.code === 'BLOCKED' ? 'warn' : 'bad', text: e instanceof Error ? e.message : 'Something went wrong.' });

  const sync = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const fetched = tagOrders(await blinkitFetchOrders(), researchIngredients, ingredientAliases);
      const merged = mergeOrders(orders, fetched);
      const p = pantryAdds(settings.pantry ?? {}, merged, settings.groceryImported ?? [], nameOf);
      updateSettings({ groceryOrders: merged, groceryImported: p.imported, pantry: p.pantry });
      setMsg({ tone: 'ok', text: `${fetched.length} orders read. ${p.added ? `${p.added} items added to your kitchen.` : 'Your kitchen was already up to date.'}` });
    } catch (e) {
      if (e instanceof BlinkitError && e.code === 'AUTH') setConn({ connected: false, phone: null });
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const sendOtp = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await blinkitSendOtp(phone);
      setOtpSent(true);
      setMsg({ tone: 'info', text: 'Blinkit sent you an OTP by SMS.' });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await blinkitVerifyOtp(otp);
      setConn(await blinkitStatus());
      setOtp('');
      setOtpSent(false);
      setBusy(false);
      await sync();
    } catch (e) {
      fail(e);
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenTop title="My groceries" subtitle="From your Blinkit orders" fallback="/(tabs)/track" />
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {!featureFlags.groceryOrders ? <Notice tone="warn">This feature is switched off.</Notice> : null}
        {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}

        <Section title="Blinkit">
          {!blinkitSupported() ? (
            <Text style={k.muted}>Blinkit works in the phone app only. Orders you already synced on your phone show below.</Text>
          ) : conn?.connected ? (
            <>
              <Text style={k.body}>Connected{conn.phone ? ` as ${conn.phone}` : ''}. FitPlate only reads your past orders; it never orders or pays.</Text>
              <GradientButton title={busy ? 'Reading your orders…' : 'Sync my orders'} onPress={sync} disabled={busy} style={{ marginTop: 10 }} />
              <PressableScale
                onPress={() => {
                  void blinkitSignOut().then(() => setConn({ connected: false, phone: null }));
                }}
                accessibilityLabel="Disconnect Blinkit"
                style={{ marginTop: 10, alignSelf: 'flex-start' }}
              >
                <Text style={{ color: colors.muted, fontWeight: '700' }}>Disconnect Blinkit</Text>
              </PressableScale>
            </>
          ) : (
            <>
              <Text style={k.muted}>Sign in with your Blinkit phone number. Your Blinkit login stays on this phone. Blinkit has no official app connection, so this can stop working if Blinkit changes its site.</Text>
              {!otpSent ? (
                <>
                  <TextInput value={phone} onChangeText={setPhone} placeholder="10-digit mobile number" placeholderTextColor={colors.muted} keyboardType="phone-pad" maxLength={14} style={input} accessibilityLabel="Blinkit mobile number" />
                  <GradientButton title={busy ? 'Sending…' : 'Send OTP'} onPress={sendOtp} disabled={busy || phone.replace(/\D/g, '').length < 10} style={{ marginTop: 10 }} />
                </>
              ) : (
                <>
                  <TextInput value={otp} onChangeText={setOtp} placeholder="OTP from the SMS" placeholderTextColor={colors.muted} keyboardType="number-pad" maxLength={8} style={input} accessibilityLabel="Blinkit OTP" />
                  <GradientButton title={busy ? 'Checking…' : 'Connect Blinkit'} onPress={verify} disabled={busy || otp.trim().length < 4} style={{ marginTop: 10 }} />
                </>
              )}
            </>
          )}
        </Section>

        {orders.length === 0 ? (
          <Notice>Once Blinkit is connected and synced, your kitchen fills itself and the sections below appear.</Notice>
        ) : (
          <>
            <Section title="Use soon">
              {fresh.filter((f) => f.daysLeft <= 3).length === 0 ? (
                <Text style={k.muted}>Nothing from your orders needs using in the next 3 days.</Text>
              ) : (
                fresh
                  .filter((f) => f.daysLeft <= 3)
                  .slice(0, 6)
                  .map((f) => (
                    <View key={f.key} style={row}>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <View style={{ flex: 1 }}>
                          <Text style={k.strong}>{f.name}</Text>
                          <Text style={[type.small, { color: f.daysLeft <= 1 ? colors.warn : colors.muted }]}>{dayLabel(f.daysLeft)} · estimated from the research shelf life</Text>
                        </View>
                        <PressableScale onPress={() => updateSettings({ groceryUsedUp: { ...usedUp, [f.key]: now } })} accessibilityLabel={`${f.name} is used up`} style={{ padding: 8 }}>
                          <Text style={{ color: colors.accent, fontWeight: '800' }}>Used up</Text>
                        </PressableScale>
                      </View>
                      {usesOf(f.ingredientId).map((d) => (
                        <PressableScale key={d.id} onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: d.id } })} accessibilityLabel={`Open ${d.name}`} style={{ marginTop: 4 }}>
                          <Text style={{ color: colors.text }}>Cook: {d.name}</Text>
                        </PressableScale>
                      ))}
                    </View>
                  ))
              )}
            </Section>

            <Section title="Restock radar">
              {radar.length === 0 ? (
                <Text style={k.muted}>Nothing you buy regularly is due yet. FitPlate learns your rhythm after three orders of the same thing.</Text>
              ) : (
                radar.slice(0, 6).map((r) => (
                  <View key={r.ingredientId} style={[row, { flexDirection: 'row', alignItems: 'center' }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={k.strong}>{r.name}</Text>
                      <Text style={k.muted}>You buy it about every {r.everyDays} days · {dueLabel(r.dueInDays)}</Text>
                    </View>
                    <PressableScale onPress={() => void openExternal(blinkitSearchUrl(r.name))} accessibilityLabel={`Find ${r.name} on Blinkit`} style={{ padding: 8 }}>
                      <Text style={{ color: colors.accent, fontWeight: '800' }}>Blinkit</Text>
                    </PressableScale>
                  </View>
                ))
              )}
            </Section>

            <Section title="This week's basket">
              {!health ? (
                <Text style={k.muted}>No Blinkit orders in the last 7 days.</Text>
              ) : (
                <>
                  <Text style={[type.h2, { color: health.score >= 70 ? colors.accent : health.score >= 45 ? colors.text : colors.warn }]}>{health.score} / 100</Text>
                  <Text style={k.muted}>
                    {health.items} items: {health.counts.protein} protein, {health.counts.veg} fruit and veg, {health.counts.fibre} whole grain, {health.counts.packaged} packaged snacks, {health.counts.sugary} sweet or fizzy.
                  </Text>
                  {health.notes.map((n) => (
                    <Text key={n} style={[k.body, { marginTop: 6 }]}>{n}</Text>
                  ))}
                </>
              )}
            </Section>

            <Section title={`Money in ${spend.month}`}>
              <Text style={k.body}>Groceries on Blinkit: ₹{spend.groceryInr.toLocaleString('en-IN')} ({spend.groceryOrders} orders)</Text>
              {consent ? (
                <Text style={[k.body, { marginTop: 4 }]}>Food ordered on Swiggy: ₹{spend.foodInr.toLocaleString('en-IN')} ({spend.foodOrders} orders)</Text>
              ) : (
                <Text style={[k.muted, { marginTop: 4 }]}>Allow Swiggy order history in Shopping & vendors to see food-order spend here too.</Text>
              )}
              <PressableScale onPress={() => router.push('/(tabs)/progress')} accessibilityLabel="See what cooking saved you" style={{ marginTop: 8 }}>
                <Text style={{ color: colors.accent, fontWeight: '800' }}>See what cooking saved you</Text>
              </PressableScale>
            </Section>

            <Section title="Your prices">
              {prices.length === 0 ? (
                <Text style={k.muted}>No prices yet: FitPlate needs the pack size and price of an item to work out a per-kg price.</Text>
              ) : (
                <>
                  <Text style={k.muted}>Dish costs now use what you paid on Blinkit for these, instead of the research estimate.</Text>
                  {prices.slice(0, 12).map((p) => (
                    <Text key={p.ingredientId} style={[k.body, { marginTop: 4 }]}>
                      {nameOf(p.ingredientId) ?? p.product}: ₹{p.perUnit} per {p.unit}
                    </Text>
                  ))}
                </>
              )}
            </Section>

            <GradientButton title="What can I cook with this?" variant="glass" onPress={() => router.push('/fridge')} style={{ marginTop: 16 }} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const input = { marginTop: 10, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 12, color: colors.text, fontSize: 16 } as const;
const row = { marginTop: 10, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.border } as const;
