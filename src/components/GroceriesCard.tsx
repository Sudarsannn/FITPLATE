import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { featureFlags } from '../config/featureFlags';
import { getIngredient } from '../data/research';
import { useStore } from '../lib/store';
import { freshness, restockRadar } from '../services/groceries';
import { colors, type } from '../theme';
import { IconBadge } from './Icon';
import { Glass, PressableScale } from './ui';

/** Today: Blinkit groceries to use soon and staples due for a restock (flag `groceryOrders`). Hidden when there is nothing. */
export function GroceriesCard() {
  const { settings } = useStore();
  const [now] = useState(() => Date.now());
  const orders = settings.groceryOrders;
  const usedUp = settings.groceryUsedUp;
  const soon = useMemo(() => (orders ? freshness(orders, getIngredient, usedUp ?? {}, now).filter((f) => f.daysLeft <= 1) : []), [orders, usedUp, now]);
  const due = useMemo(() => (orders ? restockRadar(orders, (id) => getIngredient(id)?.name, now).filter((r) => r.dueInDays <= 0) : []), [orders, now]);
  if (!featureFlags.groceryOrders || (!soon.length && !due.length)) return null;
  const lines = [
    soon.length ? `Use soon: ${soon.slice(0, 3).map((f) => f.name).join(', ')}` : null,
    due.length ? `Probably running out: ${due.slice(0, 3).map((r) => r.name).join(', ')}` : null,
  ].filter(Boolean) as string[];
  return (
    <PressableScale onPress={() => router.push('/groceries')} scaleTo={0.98} accessibilityLabel="Open my groceries" style={{ marginTop: 14 }}>
      <Glass>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <IconBadge name="basket-outline" color={colors.accent} size={40} radius={14} />
          <View style={{ flex: 1 }}>
            <Text style={[type.h2, { color: colors.text }]}>Your groceries</Text>
            {lines.map((l) => (
              <Text key={l} style={[type.small, { color: colors.muted }]} numberOfLines={2}>{l}</Text>
            ))}
          </View>
        </View>
      </Glass>
    </PressableScale>
  );
}
