import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DishImageSlot } from '../components/dishes/parts';
import { ChoiceCard, FlowStep } from '../components/FlowStep';
import { Chip, GradientButton } from '../components/ui';
import { Checkbox, k, Loading, Notice, SampleBanner, ScreenTop } from '../components/vendors/kit';
import { MacroSplitBar } from '../components/viz';
import { addActiveOrder } from '../lib/activeOrders';
import { useResearchDishes } from '../lib/useResearch';
import { useStore } from '../lib/store';
import { useVendors } from '../lib/useVendors';
import type { Dish } from '../models/research';
import type { ShoppingItem } from '../models/prefs';
import { AiRequestError, createDishWithAi, PHASES, type AiPhase } from '../services/ai/client';
import { assessMissing } from '../services/cookability';
import { headlineOrderPrice, totalMinutes } from '../services/dishLibrary';
import { addBought, coverage } from '../services/pantry';
import { dishCost } from '../services/vendors';
import { buildShoppingItems, itemAmountLabel, newShoppingList } from '../services/vendors/basket';
import { matchDish } from '../services/vendors/match';
import { blinkitSearchUrl, openExternal, swiggySearchUrl, zeptoSearchUrl } from '../services/vendors/openApp';
import { VendorError } from '../services/vendors/types';
import { colors, radius, type } from '../theme';

type Item = { key: string; name: string; qty: number; price: number | null; dish: Dish | null; choice: 'cook' | 'order'; prep: boolean; meals: 1 | 2 | 3 };
type Stage = 'items' | 'order' | 'ingredients' | 'online' | 'links' | 'offline';

/** Portions to cook for one item: people times meals when meal prepping. */
const portionsOf = (i: Item) => Math.min(12, i.qty * (i.prep ? i.meals : 1));

/**
 * "Analyse my Swiggy Checkout": one decision per screen.
 * 1 Your basket: go through each item and choose cook or order, how many, and meal prep.
 * 2 Order first (items you order, so they arrive while you cook), with a floating ETA afterwards.
 * 3 Ingredients: tick what you have, then start cooking, buy offline or buy online.
 * Online and offline each show only their own options, then one plan page and the cooking itself.
 */
export default function Analyse() {
  const { mode, food } = useVendors();
  const dishes = useResearchDishes();
  const store = useStore();
  const pantry = store.settings.pantry ?? {};
  const [items, setItems] = useState<Item[]>([]);
  const [tab, setTab] = useState(0);
  const [stage, setStage] = useState<Stage>('items');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [making, setMaking] = useState<{ key: string; phase: AiPhase } | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [scope, setScope] = useState<'all' | 'need'>('need');
  const [have, setHave] = useState<Record<string, boolean>>({});
  const [vendor, setVendor] = useState<'blinkit' | 'zepto'>('blinkit');
  const [ticked, setTicked] = useState<Record<string, boolean>>({});

  const cook = items.filter((i) => i.choice === 'cook' && i.dish);
  const order = items.filter((i) => i.choice === 'order');
  const shopping: ShoppingItem[] = useMemo(() => buildShoppingItems(cook.map((i) => ({ dish: i.dish!, servings: portionsOf(i) }))), [cook]);
  const missing = shopping.filter((s) => !have[s.key]);
  const missingKeys = useMemo(() => new Set(missing.map((m) => m.key)), [missing]);
  const verdicts = cook.map((i) => ({ item: i, a: assessMissing(i.dish!, missingKeys) }));
  const blockers = verdicts.filter((v) => !v.a.canCook);
  const canStart = blockers.length === 0;

  const ids = cook.map((i) => i.dish!.id).join(',');
  const servingsParam = cook.map((i) => String(portionsOf(i))).join(',');
  const toSummary = (missingNow: string[], via = 'self') => router.push({ pathname: '/cook-summary', params: { dishes: ids, servings: servingsParam, missing: missingNow.join('|'), via } });

  const createFor = async (keys: string[]) => {
    setAiError(null);
    for (const key of keys) {
      const item = items.find((i) => i.key === key);
      if (!item || item.dish) continue;
      try {
        setMaking({ key, phase: 'matching' });
        const r = await createDishWithAi({ name: item.name, description: item.name }, { onPhase: (phase) => setMaking({ key, phase }) });
        setItems((cur) => cur.map((i) => (i.key === key ? { ...i, dish: r.dish, choice: 'cook' } : i)));
      } catch (e) {
        setAiError(e instanceof AiRequestError ? e.message : 'Couldn’t create that recipe.');
        break;
      }
    }
    setMaking(null);
  };

  const mk = (name: string, qty: number, price: number | null, key: string): Item => {
    const m = matchDish(name, dishes);
    return { key, name, qty: Math.max(1, qty), price, dish: m?.dish ?? null, choice: m ? 'cook' : 'order', prep: false, meals: 2 };
  };

  const readCart = async () => {
    setLoading(true);
    setError(null);
    try {
      const st = await food.status();
      if (!st.connected) throw new VendorError('OTHER', 'Swiggy is not connected. Connect it in App settings, or add the dishes by hand below.');
      const addr = (await food.getAddresses())[0]?.id;
      if (!addr) throw new VendorError('OTHER', 'Add a delivery address in Swiggy first.');
      const cart = await food.getFoodCart(addr);
      if (!cart.lines.length) throw new VendorError('OTHER', 'Your Swiggy cart is empty. Add the dishes there, or add them by hand below.');
      setItems(cart.lines.map((l, n) => mk(l.name, l.quantity, l.price, `${l.itemId}-${n}`)));
      setTab(0);
    } catch (e) {
      setError(e instanceof VendorError ? e.message : 'Couldn’t read your Swiggy cart.');
    } finally {
      setLoading(false);
    }
  };

  const hits = q.trim().length > 1 ? dishes.filter((d) => d.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 5) : [];
  const patch = (key: string, p: Partial<Item>) => setItems((cur) => cur.map((i) => (i.key === key ? { ...i, ...p } : i)));

  const startIngredients = () => {
    const items2 = buildShoppingItems(cook.map((i) => ({ dish: i.dish!, servings: portionsOf(i) })));
    setScope('need');
    setHave(Object.fromEntries(items2.map((s) => [s.key, coverage(pantry, s).status === 'enough'])));
    setStage('ingredients');
  };
  const afterItems = () => (order.length ? setStage('order') : startIngredients());
  const setScopeAndHave = (next: 'all' | 'need') => {
    setScope(next);
    setHave(Object.fromEntries(shopping.map((s) => [s.key, next === 'need' && coverage(pantry, s).status === 'enough'])));
  };

  const ingredientText = (i: ShoppingItem) => `${i.name}${i.quantity != null ? ` · ${itemAmountLabel(i)}` : ''}`;

  // Step 2: order first.
  if (stage === 'order') {
    const placedAll = () => {
      order.forEach((i) => addActiveOrder({ id: `food-${i.key}-${Date.now()}`, vendor: 'Swiggy', label: i.name, placedAt: Date.now(), etaMin: 35, live: false }));
      if (cook.length) startIngredients();
      else router.replace('/(tabs)');
    };
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenTop title="Analyse my Swiggy Checkout" fallback="/(tabs)" />
        <FlowStep key="order" index={1} total={4} title="Order these first" subtitle="They arrive while you cook the rest. FitPlate never takes payment: you place the order in Swiggy." onBack={() => setStage('items')}>
          {order.map((i) => (
            <View key={i.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
              <Text style={[k.strong, { flex: 1 }]}>{i.qty} × {i.name}</Text>
              <Pressable onPress={() => openExternal(swiggySearchUrl(i.name))} accessibilityRole="link" style={s.pill}>
                <Text style={{ color: '#1A1000', fontWeight: '800' }}>Open Swiggy</Text>
              </Pressable>
            </View>
          ))}
          <Notice tone="info">After you order, a small timer shows near the top while you cook. Swiggy’s own time is shown when the app can read it, otherwise it is a rough guess.</Notice>
          <GradientButton title={cook.length ? 'I have ordered, now the cooking' : 'I have ordered'} onPress={placedAll} style={{ marginTop: 16 }} />
        </FlowStep>
      </SafeAreaView>
    );
  }

  // Step 3: ingredients.
  if (stage === 'ingredients') {
    const allHave = missing.length === 0;
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenTop title="Analyse my Swiggy Checkout" fallback="/(tabs)" />
        <FlowStep key="ingredients" index={2} total={4} title="Your ingredients" subtitle="Tick what you already have." onBack={() => setStage('items')}>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 6 }}>
            <Chip label="Buy everything" active={scope === 'all'} onPress={() => setScopeAndHave('all')} />
            <Chip label="Buy only what I don't have" active={scope === 'need'} onPress={() => setScopeAndHave('need')} />
          </View>
          {shopping.map((it) => {
            const c = coverage(pantry, it);
            return (
              <Pressable key={it.key} onPress={() => setHave((h) => ({ ...h, [it.key]: !h[it.key] }))} accessibilityRole="checkbox" accessibilityState={{ checked: !!have[it.key] }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
                <Checkbox on={!!have[it.key]} onPress={() => setHave((h) => ({ ...h, [it.key]: !h[it.key] }))} label={`I have ${it.name}`} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '700', opacity: have[it.key] ? 0.6 : 1 }}>{ingredientText(it)}</Text>
                  <Text style={[type.small, { color: colors.muted }]}>{c.status === 'enough' ? 'You have enough in your kitchen' : c.status === 'some' ? 'You have some' : 'Not in your kitchen'}</Text>
                </View>
              </Pressable>
            );
          })}
          {!canStart ? (
            <Notice tone="warn">
              {blockers.map((b) => `Without ${b.a.blockers.join(' and ')} you can't make ${b.item.dish!.name}.`).join(' ')} Tick it if you have it, or buy it.
            </Notice>
          ) : !allHave ? (
            <Notice tone="info">You can cook without {missing.length === 1 ? 'this one' : 'these'}. The next page says what you lose.</Notice>
          ) : null}
          <GradientButton title={allHave ? 'I have everything, start cooking' : 'Start cooking with what I have'} disabled={!canStart} onPress={() => toSummary(missing.map((m) => m.key))} style={{ marginTop: 14 }} />
          <GradientButton title="Buy this offline" variant="glass" disabled={allHave} onPress={() => setStage('offline')} style={{ marginTop: 10 }} />
          <GradientButton title="Buy this online" variant="glass" disabled={allHave} onPress={() => setStage('online')} style={{ marginTop: 10 }} />
        </FlowStep>
      </SafeAreaView>
    );
  }

  // Online: only online choices, each with what it cannot do.
  if (stage === 'online') {
    const goSwiggy = () => {
      const list = newShoppingList(cook.map((i) => ({ dish: i.dish!, servings: portionsOf(i) })), store.settings.brandChoice);
      const id = store.saveShoppingList({ ...list, items: list.items.map((it) => ({ ...it, included: missingKeys.has(it.key) })) });
      router.push({ pathname: '/checkout/instamart', params: { list: id, cook: '1', dishes: ids, servings: servingsParam } });
    };
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenTop title="Analyse my Swiggy Checkout" fallback="/(tabs)" />
        <FlowStep key="online" index={2} total={4} title="Where from?" subtitle={`${missing.length} item${missing.length === 1 ? '' : 's'} to get.`} onBack={() => setStage('ingredients')}>
          <ChoiceCard icon="cart-outline" tone="primary" title="Swiggy Instamart" body="Fills your cart and places the order here." onPress={goSwiggy} />
          <Text style={cav}>Needs Swiggy connected. Some items may not be in stock, and you can swap them on the next page.</Text>
          <ChoiceCard icon="flash-outline" title="Blinkit" body="Opens Blinkit for each item." onPress={() => { setVendor('blinkit'); setStage('links'); }} />
          <Text style={cav}>Does not fill the cart for you and shows no prices here. You add each item yourself.</Text>
          <ChoiceCard icon="flash-outline" title="Zepto" body="Opens Zepto for each item." onPress={() => { setVendor('zepto'); setStage('links'); }} />
          <Text style={cav}>Zepto has no connection to apps, so no cart, no prices and no order tracking here.</Text>
        </FlowStep>
      </SafeAreaView>
    );
  }

  if (stage === 'links') {
    const open = (n: string) => openExternal(vendor === 'blinkit' ? blinkitSearchUrl(n) : zeptoSearchUrl(n));
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenTop title="Analyse my Swiggy Checkout" fallback="/(tabs)" />
        <FlowStep key="links" index={2} total={4} title={vendor === 'blinkit' ? 'Order on Blinkit' : 'Order on Zepto'} subtitle="Tap each item to find it, then come back." onBack={() => setStage('online')}>
          {missing.map((it) => (
            <View key={it.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
              <Text style={[k.strong, { flex: 1 }]}>{ingredientText(it)}</Text>
              <Pressable onPress={() => open(it.name)} accessibilityRole="link" style={s.pill}>
                <Text style={{ color: '#1A1000', fontWeight: '800' }}>Open</Text>
              </Pressable>
            </View>
          ))}
          <GradientButton title="I have ordered, on to cooking" onPress={() => toSummary([], vendor)} style={{ marginTop: 18 }} />
        </FlowStep>
      </SafeAreaView>
    );
  }

  // Offline: a neat tick list, then in or out of "my ingredients".
  if (stage === 'offline') {
    const go = (addToKitchen: boolean) => {
      if (addToKitchen) store.updateSettings({ pantry: addBought(pantry, missing) });
      toSummary([]);
    };
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenTop title="Analyse my Swiggy Checkout" fallback="/(tabs)" />
        <FlowStep key="offline" index={2} total={4} title="Shopping list" subtitle="Tick each item as you pick it up." onBack={() => setStage('ingredients')}>
          {missing.map((it) => (
            <Pressable key={it.key} onPress={() => setTicked((t) => ({ ...t, [it.key]: !t[it.key] }))} accessibilityRole="checkbox" accessibilityState={{ checked: !!ticked[it.key] }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
              <Checkbox on={!!ticked[it.key]} onPress={() => setTicked((t) => ({ ...t, [it.key]: !t[it.key] }))} label={`Got ${it.name}`} />
              <Text style={{ flex: 1, color: colors.text, fontWeight: '700', textDecorationLine: ticked[it.key] ? 'line-through' : 'none' }}>{ingredientText(it)}</Text>
            </Pressable>
          ))}
          <GradientButton title="Add to my ingredients and start cooking" onPress={() => go(true)} style={{ marginTop: 18 }} />
          <GradientButton title="Just start cooking" variant="glass" onPress={() => go(false)} style={{ marginTop: 10 }} />
        </FlowStep>
      </SafeAreaView>
    );
  }

  // Step 1: the basket, one item at a time.
  const cur = items[tab];
  const undecided = items.some((i) => i.choice === 'cook' && !i.dish);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenTop title="Analyse my Swiggy Checkout" subtitle="Decide what to cook and what to order" fallback="/(tabs)" />
      <FlowStep key="items" index={0} total={4} title={items.length ? 'Your basket' : 'Start with your cart'} scrollKey={tab}>
        {mode === 'sample' ? <SampleBanner /> : null}
        {items.length === 0 ? (
          <>
            <Text style={[k.muted, { marginBottom: 10 }]}>Build your cart in Swiggy, then tap below. FitPlate reads the cart (it never places an order here) and lines each dish up against its recipe.</Text>
            <GradientButton title="Read my Swiggy cart" onPress={readCart} />
            {loading ? <Loading label="Reading your cart…" /> : null}
            {error ? <Notice tone="warn">{error}</Notice> : null}
          </>
        ) : null}

        <Text style={[type.label, { color: colors.muted, marginTop: items.length ? 0 : 20 }]}>{items.length ? 'ADD ANOTHER DISH' : 'OR ADD DISHES BY HAND'}</Text>
        <TextInput value={q} onChangeText={setQ} placeholder="Search a FitPlate dish" placeholderTextColor={colors.muted} style={{ color: colors.text, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 12, marginTop: 6 }} />
        {hits.map((d) => (
          <Pressable
            key={d.id}
            onPress={() => {
              setItems((cur2) => [...cur2, mk(d.name, 1, headlineOrderPrice(d)?.avg ?? null, `${d.id}-${cur2.length}`)]);
              setTab(items.length);
              setQ('');
            }}
            style={{ paddingVertical: 10 }}
          >
            <Text style={k.strong}>+ {d.name}</Text>
          </Pressable>
        ))}

        {items.length ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 12 }}>
              {items.map((i, n) => (
                <Chip key={i.key} label={i.name} icon={i.choice === 'cook' ? 'flame-outline' : 'bicycle-outline'} active={n === tab} onPress={() => setTab(n)} />
              ))}
            </ScrollView>
            {cur ? <ItemCard item={cur} onPatch={(p) => patch(cur.key, p)} onCreate={() => createFor([cur.key])} making={making?.key === cur.key ? making.phase : null} busy={!!making} /> : null}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 }}>
              <Pressable onPress={() => setTab((t) => Math.max(0, t - 1))} disabled={tab === 0} accessibilityRole="button" style={{ opacity: tab === 0 ? 0.35 : 1, paddingVertical: 8 }}>
                <Text style={{ color: colors.accent, fontWeight: '800' }}>Previous item</Text>
              </Pressable>
              <Text style={k.muted}>Item {tab + 1} of {items.length}</Text>
              <Pressable onPress={() => setTab((t) => Math.min(items.length - 1, t + 1))} disabled={tab >= items.length - 1} accessibilityRole="button" style={{ opacity: tab >= items.length - 1 ? 0.35 : 1, paddingVertical: 8 }}>
                <Text style={{ color: colors.accent, fontWeight: '800' }}>Next item</Text>
              </Pressable>
            </View>
            {items.filter((i) => !i.dish).length > 1 && !making ? (
              <Pressable onPress={() => createFor(items.filter((i) => !i.dish).map((i) => i.key))} accessibilityRole="button" style={{ marginTop: 6 }}>
                <Text style={{ color: colors.violet, fontWeight: '800' }}>Create recipes for all {items.filter((i) => !i.dish).length} missing dishes with AI</Text>
              </Pressable>
            ) : null}
            {aiError ? <Notice tone="warn">{aiError}</Notice> : null}
            <Notice tone="info">{cook.length} to cook, {order.length} to order.</Notice>
            <GradientButton title={order.length ? 'Next: order first' : cook.length ? 'Next: your ingredients' : 'Pick at least one'} onPress={afterItems} disabled={(!cook.length && !order.length) || undecided || !!making} style={{ marginTop: 8 }} />
          </>
        ) : null}
      </FlowStep>
    </SafeAreaView>
  );
}

/** One basket item: the dish at a glance, how many people, cook or order, and meal prep. */
function ItemCard({ item, onPatch, onCreate, making, busy }: { item: Item; onPatch: (p: Partial<Item>) => void; onCreate: () => void; making: AiPhase | null; busy: boolean }) {
  const d = item.dish;
  const portions = portionsOf(item);
  const make = d ? dishCost(d, portions)?.inr ?? null : null;
  const swiggy = item.price != null ? item.price * item.qty : null;
  const saving = make != null && swiggy != null ? swiggy - make : null;
  const cooking = item.choice === 'cook';
  return (
    <Animated.View key={item.key} entering={FadeInRight.duration(300)} style={{ marginTop: 4 }}>
      {d ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 12 }}>
          <DishImageSlot dish={d} size={84} label={false} />
          <View style={{ flex: 1, gap: 6 }}>
            <MacroSplitBar macros={d.nutritionPerServing} height={6} />
            {saving != null && saving > 0 ? (
              <View style={s.saveChip}>
                <Ionicons name="trending-down" size={13} color={colors.accent} />
                <Text style={s.saveText}>Cooking saves about ₹{Math.round(saving)}</Text>
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
      <Text style={[type.h2, { color: colors.text }]}>{item.name}</Text>
      {d ? (
        <>
          <Text style={[k.muted, { marginTop: 4 }]}>
            {d.nutritionPerServing.kcal} kcal and {d.nutritionPerServing.proteinG} g protein a serving · about {totalMinutes(d)} min to cook
          </Text>
          <Text style={[k.muted, { marginTop: 2 }]}>
            {swiggy != null ? `Swiggy ₹${swiggy}` : 'Swiggy price not shown'}
            {make != null ? ` · about ₹${make} to make` : ''}
          </Text>
          <Pressable onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: d.id } })} accessibilityRole="link" style={{ marginTop: 6 }}>
            <Text style={{ color: colors.accent, fontWeight: '700' }}>Open the full dish page</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Notice tone="warn">FitPlate has no researched recipe for this one. Order it, or let AI write the recipe from our research and the web.</Notice>
          {making ? (
            <Loading label={`${PHASES.find((p) => p.id === making)?.label ?? 'Working'}…`} />
          ) : (
            <Pressable onPress={onCreate} disabled={busy} accessibilityRole="button" style={[s.aiBtn, busy && { opacity: 0.5 }]}>
              <Ionicons name="sparkles-outline" size={16} color={colors.violet} />
              <Text style={{ color: colors.violet, fontWeight: '800' }}>Create this recipe with AI</Text>
            </Pressable>
          )}
        </>
      )}

      <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
        <Pressable onPress={() => d && onPatch({ choice: 'cook' })} accessibilityRole="button" accessibilityState={{ selected: cooking }} style={[s.seg, cooking && s.segOn, !d && { opacity: 0.4 }]}>
          <Ionicons name="flame-outline" size={18} color={cooking ? '#06210F' : colors.text} />
          <Text style={{ color: cooking ? '#06210F' : colors.text, fontWeight: '800' }}>Cook it</Text>
        </Pressable>
        <Pressable onPress={() => onPatch({ choice: 'order' })} accessibilityRole="button" accessibilityState={{ selected: !cooking }} style={[s.seg, !cooking && s.segOn]}>
          <Ionicons name="bicycle-outline" size={18} color={!cooking ? '#06210F' : colors.text} />
          <Text style={{ color: !cooking ? '#06210F' : colors.text, fontWeight: '800' }}>Order it</Text>
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 }}>
        <Text style={k.strong}>{cooking ? 'Cooking for' : 'How many'}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Pressable onPress={() => onPatch({ qty: Math.max(1, item.qty - 1) })} accessibilityRole="button" accessibilityLabel="Fewer" style={s.round}>
            <Ionicons name="remove" size={18} color={colors.text} />
          </Pressable>
          <Text style={{ color: colors.text, fontWeight: '900', fontSize: 18, minWidth: 70, textAlign: 'center' }}>{item.qty} {cooking ? (item.qty === 1 ? 'person' : 'people') : ''}</Text>
          <Pressable onPress={() => onPatch({ qty: Math.min(8, item.qty + 1) })} accessibilityRole="button" accessibilityLabel="More" style={s.round}>
            <Ionicons name="add" size={18} color={colors.text} />
          </Pressable>
        </View>
      </View>

      <View style={[{ marginTop: 16, opacity: cooking ? 1 : 0.35 }]} pointerEvents={cooking ? 'auto' : 'none'}>
        <Pressable onPress={() => onPatch({ prep: !item.prep })} accessibilityRole="checkbox" accessibilityState={{ checked: item.prep, disabled: !cooking }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Checkbox on={item.prep} onPress={() => onPatch({ prep: !item.prep })} label="Meal prep" />
          <View style={{ flex: 1 }}>
            <Text style={k.strong}>Meal prep</Text>
            <Text style={k.muted}>Cook extra now and eat it over the next few days.</Text>
          </View>
        </Pressable>
        {item.prep ? (
          <View style={{ marginTop: 12 }}>
            <Text style={k.muted}>How many meals? Up to 3, because food kept longer is not safe to eat.</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              {([1, 2, 3] as const).map((n) => (
                <Chip key={n} label={`${n}`} active={item.meals === n} onPress={() => onPatch({ meals: n })} />
              ))}
            </View>
            <Text style={[k.strong, { marginTop: 10 }]}>
              {item.qty} {item.qty === 1 ? 'person' : 'people'} × {item.meals} {item.meals === 1 ? 'meal' : 'meals'} = {portions} portions
            </Text>
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
}

const cav = { color: colors.muted, fontSize: 12.5, lineHeight: 17, marginTop: 6, marginLeft: 6 } as const;

const s = StyleSheet.create({
  pill: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.warm },
  aiBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: 'rgba(167,139,250,0.12)', borderWidth: 1, borderColor: 'rgba(167,139,250,0.35)' },
  saveChip: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: 'rgba(61,220,132,0.12)' },
  saveText: { color: colors.accent, fontWeight: '800', fontSize: 12 },
  seg: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: radius.lg, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  segOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
});
