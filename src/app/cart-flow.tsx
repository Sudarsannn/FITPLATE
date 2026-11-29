import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChoiceCard, FlowStep } from '../components/FlowStep';
import { GradientButton } from '../components/ui';
import { Checkbox, k, Loading, Notice, SampleBanner, ScreenTop } from '../components/vendors/kit';
import { useResearchDishes } from '../lib/useResearch';
import { useStore } from '../lib/store';
import { useVendors } from '../lib/useVendors';
import type { Dish } from '../models/research';
import type { ShoppingItem } from '../models/prefs';
import { coverage, onlyMissing } from '../services/pantry';
import { buildShoppingItems, itemAmountLabel } from '../services/vendors/basket';
import { matchDish } from '../services/vendors/match';
import { VendorError } from '../services/vendors/types';
import { colors, radius, type } from '../theme';

type Line = { key: string; name: string; qty: number; dish: Dish | null; on: boolean };
type Step = 'cart' | 'list' | 'what' | 'how' | 'store' | 'online';
const ORDER: Step[] = ['cart', 'list', 'what', 'how'];

/**
 * Swiggy cart, then cook, then buy: one step per screen (review 29 Nov, section 8).
 * 1 Your cart: pick the dishes you can make. 2 One ingredient list (have and don't have).
 * 3 Order only what I need, or everything. 4 Buy online, at the store, or I already have it.
 * Store opens a tick list; online asks which app; then on to cooking.
 */
export default function CartFlow() {
  const { mode, food } = useVendors();
  const dishes = useResearchDishes();
  const { settings } = useStore();
  const pantry = settings.pantry ?? {};
  const [step, setStep] = useState<Step>('cart');
  const [lines, setLines] = useState<Line[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [scope, setScope] = useState<'need' | 'all'>('need');
  const [ticked, setTicked] = useState<Record<string, boolean>>({});

  const chosen = lines.filter((l) => l.on && l.dish);
  const items: ShoppingItem[] = useMemo(() => buildShoppingItems(chosen.map((l) => ({ dish: l.dish!, servings: Math.min(8, Math.max(1, l.qty)) }))), [chosen]);
  const haveRows = items.map((i) => ({ item: i, c: coverage(pantry, i) }));
  const toBuy: ShoppingItem[] = scope === 'need' ? onlyMissing(items, pantry).filter((i) => i.included) : items;

  const readCart = async () => {
    setLoading(true);
    setError(null);
    try {
      const st = await food.status();
      if (!st.connected) throw new VendorError('OTHER', 'Connect Swiggy first, or add dishes by hand below.');
      const addrs = await food.getAddresses();
      if (!addrs[0]) throw new VendorError('OTHER', 'Add a delivery address in Swiggy first.');
      const cart = await food.getFoodCart(addrs[0].id);
      if (!cart.lines.length) throw new VendorError('OTHER', 'Your Swiggy cart is empty. Add dishes there, or add them by hand below.');
      setLines(
        cart.lines.map((l, n) => {
          const m = matchDish(l.name, dishes);
          return { key: `${l.itemId}-${n}`, name: l.name, qty: l.quantity, dish: m?.dish ?? null, on: Boolean(m) };
        }),
      );
    } catch (e) {
      setError(e instanceof VendorError ? e.message : 'Couldn’t read your Swiggy cart.');
    } finally {
      setLoading(false);
    }
  };

  const hits = q.trim().length > 1 ? dishes.filter((d) => d.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 5) : [];
  const addByHand = (d: Dish) => {
    setLines((cur) => [...cur, { key: `${d.id}-${cur.length}`, name: d.name, qty: 1, dish: d, on: true }]);
    setQ('');
  };
  const goCook = () => router.replace({ pathname: '/multicook', params: { dishes: chosen.map((l) => l.dish!.id).join(','), servings: chosen.map((l) => String(Math.min(8, Math.max(1, l.qty)))).join(','), via: 'self' } });
  const back = (to: Step) => () => setStep(to);

  const ingredientText = (i: ShoppingItem) => `${i.name}${i.quantity != null ? ` · ${itemAmountLabel(i)}` : ''}`;
  const total = 4;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenTop title="Cook from my cart" fallback="/(tabs)" />
      {step === 'cart' ? (
        <FlowStep key="cart" index={0} total={total} title="Your Swiggy cart" subtitle="Tick the dishes you can make yourself.">
          {mode === 'sample' ? <SampleBanner /> : null}
          {lines.length === 0 ? (
            <>
              <GradientButton title="Read my Swiggy cart" onPress={readCart} />
              {loading ? <Loading label="Reading your cart…" /> : null}
              {error ? <Notice tone="warn">{error}</Notice> : null}
            </>
          ) : (
            lines.map((l) => (
              <View key={l.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
                <Checkbox on={l.on} onPress={() => l.dish && setLines((cur) => cur.map((x) => (x.key === l.key ? { ...x, on: !x.on } : x)))} label={`Make ${l.name}`} />
                <View style={{ flex: 1 }}>
                  <Text style={k.strong}>{l.qty} × {l.name}</Text>
                  <Text style={k.muted}>{l.dish ? `Recipe: ${l.dish.name}` : 'No FitPlate recipe yet'}</Text>
                </View>
              </View>
            ))
          )}
          <Text style={[type.label, { color: colors.muted, marginTop: 18 }]}>OR ADD A DISH BY HAND</Text>
          <TextInput value={q} onChangeText={setQ} placeholder="Search a FitPlate dish" placeholderTextColor={colors.muted} style={{ color: colors.text, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 12, marginTop: 6 }} />
          {hits.map((d) => (
            <Text key={d.id} onPress={() => addByHand(d)} style={[k.strong, { paddingVertical: 10 }]} accessibilityRole="button">+ {d.name}</Text>
          ))}
          <GradientButton title="Proceed to cook" disabled={chosen.length === 0} onPress={() => setStep('list')} style={{ marginTop: 18 }} />
        </FlowStep>
      ) : null}

      {step === 'list' ? (
        <FlowStep key="list" index={1} total={total} title="Your ingredients" subtitle="What you have in the kitchen and what you don't." onBack={back('cart')}>
          {haveRows.map(({ item, c }) => (
            <View key={item.key} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 10 }}>
              <Text style={{ flex: 1, color: colors.text, fontWeight: '700' }}>{ingredientText(item)}</Text>
              <Text style={{ color: c.status === 'enough' ? colors.accent : colors.warn, fontWeight: '800' }}>{c.status === 'enough' ? 'Have' : c.status === 'some' ? 'Have some' : "Don't have"}</Text>
            </View>
          ))}
          <GradientButton title="Next" onPress={() => setStep('what')} style={{ marginTop: 18 }} />
        </FlowStep>
      ) : null}

      {step === 'what' ? (
        <FlowStep key="what" index={2} total={total} title="What should you buy?" onBack={back('list')}>
          <ChoiceCard icon="checkmark-done-outline" tone="primary" title="Order only what I need" body="Skips what is already in your kitchen." onPress={() => { setScope('need'); setStep('how'); }} />
          <ChoiceCard icon="basket-outline" title="Order everything" body="The full list, whatever you have." onPress={() => { setScope('all'); setStep('how'); }} />
        </FlowStep>
      ) : null}

      {step === 'how' ? (
        <FlowStep key="how" index={3} total={total} title="How will you get it?" onBack={back('what')}>
          <ChoiceCard icon="phone-portrait-outline" tone="primary" title="Buy online" body="Instamart, Blinkit or Zepto." onPress={() => setStep('online')} />
          <ChoiceCard icon="storefront-outline" title="Buy at the store" body="A list to tick off as you shop." onPress={() => setStep('store')} />
          <ChoiceCard icon="checkmark-circle-outline" title="I already have the ingredients, proceed to cook" onPress={goCook} />
        </FlowStep>
      ) : null}

      {step === 'store' ? (
        <FlowStep key="store" index={3} total={total} title="Shopping list" subtitle="Tick each item as you pick it up." onBack={back('how')}>
          {toBuy.length === 0 ? <Notice tone="ok">You have everything already.</Notice> : null}
          {toBuy.map((i) => (
            <View key={i.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 }}>
              <Checkbox on={!!ticked[i.key]} onPress={() => setTicked((t) => ({ ...t, [i.key]: !t[i.key] }))} label={`Got ${i.name}`} />
              <Text style={{ flex: 1, color: colors.text, fontWeight: '700', textDecorationLine: ticked[i.key] ? 'line-through' : 'none' }}>{ingredientText(i)}</Text>
            </View>
          ))}
          <GradientButton title="Done shopping, start cooking" onPress={goCook} style={{ marginTop: 18 }} />
        </FlowStep>
      ) : null}

      {step === 'online' ? (
        <FlowStep key="online" index={3} total={total} title="Where from?" subtitle={`${toBuy.length} item${toBuy.length === 1 ? '' : 's'} to get.`} onBack={back('how')}>
          {([['Swiggy Instamart', 'FitPlate fills the Instamart basket for you.', 'cart-outline'], ['Blinkit', 'Item-by-item Blinkit links and your past orders.', 'flash-outline'], ['Zepto', 'Item-by-item Zepto links.', 'flash-outline']] as const).map(([name, body, icon], n) => (
            <ChoiceCard
              key={name}
              icon={icon}
              tone={n === 0 ? 'primary' : undefined}
              title={name}
              body={body}
              onPress={() => router.push({ pathname: '/basket', params: { dishes: chosen.map((l) => l.dish!.id).join(','), servings: chosen.map((l) => String(Math.min(8, Math.max(1, l.qty)))).join(',') } })}
            />
          ))}
          <GradientButton title="Ordered. On to cooking" onPress={goCook} style={{ marginTop: 18 }} />
        </FlowStep>
      ) : null}
    </SafeAreaView>
  );
}
