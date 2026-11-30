import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInRight, FadeOutRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { minutesLeft, removeActiveOrder, updateActiveOrder, useActiveOrders } from '../lib/activeOrders';
import { useVendors } from '../lib/useVendors';
import { TRACK_POLL_MS } from '../services/vendors/config';
import { colors } from '../theme';

/**
 * A small floating chip near the top right with the time until online orders arrive. It sits over the status
 * bar edge, ignores touches outside itself, and opens a short list when tapped, so cooking screens stay usable.
 */
export function OrderEtaBar() {
  const orders = useActiveOrders();
  const insets = useSafeAreaInsets();
  const { im, food } = useVendors();
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (orders.length === 0) return;
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [orders.length]);

  // Ask the vendor for fresh ETAs, slowly.
  useEffect(() => {
    const live = orders.filter((o) => o.orderId && o.service);
    if (live.length === 0) return;
    let alive = true;
    const poll = async () => {
      for (const o of live) {
        try {
          const tr = o.service === 'food' ? await food.trackFoodOrder(o.orderId!) : await im.trackOrder(o.orderId!);
          if (!alive) return;
          if (tr.delivered) removeActiveOrder(o.id);
          else if (tr.etaMin != null) updateActiveOrder(o.id, { etaMin: Math.round((Date.now() - o.placedAt) / 60_000 + tr.etaMin), live: true });
        } catch {
          // keep the last ETA
        }
      }
    };
    const first = setTimeout(() => void poll(), 2000);
    const t = setInterval(() => void poll(), Math.max(60_000, TRACK_POLL_MS));
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(t);
    };
  }, [orders, im, food]);

  if (orders.length === 0) return null;
  const soonest = orders.map((o) => minutesLeft(o, now)).filter((m): m is number => m != null).sort((a, b) => a - b)[0];
  const summary = soonest == null ? `${orders.length} order${orders.length > 1 ? 's' : ''} on the way` : soonest === 0 ? 'Arriving now' : `${soonest} min`;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 6, right: 12, alignItems: 'flex-end', zIndex: 50 }}>
      <Animated.View entering={FadeInRight.duration(300)} exiting={FadeOutRight.duration(200)}>
        <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityLabel={`Online orders: ${summary}. Tap for details`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: 'rgba(16,28,22,0.92)', borderWidth: 1, borderColor: 'rgba(255,138,61,0.55)' }}>
          <Ionicons name="bicycle" size={16} color={colors.warm} />
          <Text style={{ color: colors.text, fontWeight: '800', fontSize: 13 }}>{summary}</Text>
        </Pressable>
        {open ? (
          <Animated.View entering={FadeInRight.duration(200)} style={{ marginTop: 6, padding: 12, borderRadius: 16, backgroundColor: 'rgba(16,28,22,0.96)', borderWidth: 1, borderColor: colors.border, minWidth: 220, gap: 10 }}>
            {orders.map((o) => {
              const m = minutesLeft(o, now);
              return (
                <Pressable key={o.id} onPress={() => (o.orderId && o.service !== 'food' ? router.push({ pathname: '/checkout/track', params: { order: o.orderId } }) : undefined)} accessibilityRole="button">
                  <Text style={{ color: colors.text, fontWeight: '800' }}>{o.vendor}</Text>
                  <Text style={{ color: colors.muted, fontSize: 12.5 }}>
                    {o.label} · {m == null ? 'time not shown by the app yet' : m === 0 ? 'arriving now' : `${o.live ? '' : 'about '}${m} min`}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable onPress={() => orders.forEach((o) => removeActiveOrder(o.id))} accessibilityRole="button">
              <Text style={{ color: colors.accent, fontWeight: '800', fontSize: 12.5 }}>Hide, they have arrived</Text>
            </Pressable>
          </Animated.View>
        ) : null}
      </Animated.View>
    </View>
  );
}
