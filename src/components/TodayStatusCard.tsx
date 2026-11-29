import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { getIngredient } from '../data/research';
import { dayTotals, useStore } from '../lib/store';
import { useTargets } from '../lib/useTargets';
import { leftoverStatus } from '../services/leftovers';
import { restockRadar } from '../services/groceries';
import { statusPoints } from '../services/todayStatus';
import { colors, type } from '../theme';
import { Glass, PressableScale } from './ui';

/** Today: a short status card, up to five plain points about what needs attention (low water, leftovers, refills, and so on). */
export function TodayStatusCard() {
  const { today, settings } = useStore();
  const { goal, water, health } = useTargets();
  const [now] = useState(() => Date.now());
  const t = dayTotals(today);
  const due = leftoverStatus(settings.leftovers ?? [], now).filter((l) => l.state !== 'ok').map((l) => l.name);
  const low = restockRadar(settings.groceryOrders ?? [], (id) => getIngredient(id)?.name, now).filter((r) => r.dueInDays <= 0).map((r) => r.name);
  const last = settings.orderSync?.lastAt;
  const points = statusPoints({
    hour: new Date(now).getHours(),
    waterGlasses: today.water,
    waterTarget: water.glasses,
    waterQuiet: health.waterCaution && water.source === 'general',
    mealsLogged: today.meals.length,
    kcalIn: t.kcalIn,
    kcalTarget: goal.kcal,
    proteinG: t.protein,
    proteinTarget: goal.protein,
    leftoversDue: due,
    lowStock: low,
    workoutMinToday: today.exercise.reduce((n, e) => n + (e.minutes > 0 ? e.minutes : 0), 0),
    syncStale: settings.orderSync?.mode !== undefined && settings.orderSync.mode !== 'off' && last != null && now - last > 3 * 86_400_000,
  });
  if (!points.length) return null;
  return (
    <Glass style={{ marginTop: 14 }}>
      <Text style={[type.h2, { color: colors.text }]}>Right now</Text>
      {points.map((p) => (
        <PressableScale key={p.id} onPress={() => router.push(p.route as never)} scaleTo={0.98} accessibilityLabel={p.text} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 }}>
          <Ionicons name={p.icon as keyof typeof Ionicons.glyphMap} size={20} color={colors.accent} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '700' }}>{p.text}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
        </PressableScale>
      ))}
    </Glass>
  );
}
