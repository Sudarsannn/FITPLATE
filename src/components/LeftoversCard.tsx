import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { featureFlags } from '../config/featureFlags';
import { getDish, getIngredient, researchDishes } from '../data/research';
import { reuseDishes } from '../services/fridgeRescue';
import { fitsSurvey } from '../services/surveyMatch';
import { cancelLeftoverReminder } from '../lib/reminders';
import { useStore } from '../lib/store';
import { leftoverStatus, removeLeftover } from '../services/leftovers';
import { colors, type } from '../theme';
import { IconBadge } from './Icon';
import { Glass, PressableScale } from './ui';

const when = (daysLeft: number) => (daysLeft < 0 ? 'past its safe date: best thrown out' : daysLeft === 0 ? 'use today' : daysLeft === 1 ? 'use by tomorrow' : `${daysLeft} days left`);

/** Today: leftovers put away after cooking, soonest first, with the researched remix idea (flag `savingsDashboard`). Hidden when there are none. */
export function LeftoversCard() {
  const { settings, updateSettings, profile } = useStore();
  const [now] = useState(() => Date.now());
  if (!featureFlags.savingsDashboard) return null;
  const list = settings.leftovers ?? [];
  const rows = leftoverStatus(list, now);
  if (!rows.length) return null;
  return (
    <Glass style={{ marginTop: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconBadge name="snow-outline" color={colors.blue} size={40} radius={14} />
        <View style={{ flex: 1 }}>
          <Text style={[type.h2, { color: colors.text }]}>Use up your leftovers</Text>
          <Text style={[type.small, { color: colors.muted }]}>Dates come from each dish&apos;s storage note.</Text>
        </View>
      </View>
      {rows.map((l) => (
        <View key={l.dishId} style={{ marginTop: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <PressableScale onPress={() => (getDish(l.dishId) ? router.push({ pathname: '/recipe/[id]', params: { id: l.dishId } }) : undefined)} scaleTo={0.98} style={{ flex: 1 }} accessibilityLabel={`Open ${l.name}`}>
              <Text style={{ color: colors.text, fontWeight: '800' }} numberOfLines={1}>{l.name}</Text>
              <Text style={[type.small, { color: l.state === 'ok' ? colors.muted : colors.warn }]}>{when(l.daysLeft)}</Text>
            </PressableScale>
            <PressableScale onPress={() => {
                updateSettings({ leftovers: removeLeftover(list, l.dishId) });
                void cancelLeftoverReminder(l.dishId);
              }} scaleTo={0.94} accessibilityLabel={`${l.name} is finished`} style={{ paddingHorizontal: 12, paddingVertical: 8 }}>
              <Text style={{ color: colors.accent, fontWeight: '800' }}>Finished</Text>
            </PressableScale>
          </View>
          {l.state !== 'past' && getDish(l.dishId)
            ? reuseDishes(getDish(l.dishId)!, researchDishes, { category: (id) => getIngredient(id)?.category ?? null, fits: (d) => fitsSurvey(profile.diet, profile.survey, d) }).map((r) => (
                <PressableScale key={r.dish.id} onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: r.dish.id } })} scaleTo={0.98} accessibilityLabel={`Cook ${r.dish.name} with your leftover ${l.name}`}>
                  <Text style={[type.small, { color: colors.accent, marginTop: 4, fontWeight: '700' }]}>Uses it up: {r.dish.name}</Text>
                </PressableScale>
              ))
            : null}
          {l.remix ? <Text style={[type.small, { color: colors.muted, marginTop: 2 }]} numberOfLines={3}>Remix idea: {l.remix}</Text> : null}
        </View>
      ))}
    </Glass>
  );
}
