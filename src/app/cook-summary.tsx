import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FlowStep } from '../components/FlowStep';
import { GradientButton } from '../components/ui';
import { k, Notice, ScreenTop, Section } from '../components/vendors/kit';
import { getDish } from '../data/research';
import type { Dish } from '../models/research';
import { assessMissing } from '../services/cookability';
import { totalMinutes } from '../services/dishLibrary';
import { colors, type } from '../theme';

/**
 * The page before cooking starts: what you are making, the utensils, and what you lose without the ingredients you
 * are missing. No questions here (those were answered earlier); one button starts the cooking.
 */
export default function CookSummary() {
  const { dishes: d, servings: sv, missing: m, via } = useLocalSearchParams<{ dishes?: string; servings?: string; missing?: string; via?: string }>();
  const dishes = useMemo(() => (d ?? '').split(',').map((id) => getDish(id)).filter((x): x is Dish => !!x), [d]);
  const servings = (sv ?? '').split(',').map((n) => Math.min(12, Math.max(1, Number(n) || 1)));
  const missing = useMemo(() => new Set((m ?? '').split('|').filter(Boolean)), [m]);
  const utensils = useMemo(() => [...new Set(dishes.flatMap((x) => x.equipment ?? []))], [dishes]);
  const losses = useMemo(() => dishes.map((x) => ({ dish: x, a: assessMissing(x, missing) })), [dishes, missing]);
  const anyLoss = losses.some((l) => l.a.skips.length || l.a.swaps.length);
  const minutes = dishes.reduce((n, x) => Math.max(n, totalMinutes(x) ?? 0), 0);

  const start = () => {
    if (dishes.length === 1) router.replace({ pathname: '/steps/[id]', params: { id: dishes[0].id, servings: String(servings[0] ?? 1), via: via ?? 'self' } });
    else router.replace({ pathname: '/multicook', params: { dishes: dishes.map((x) => x.id).join(','), servings: dishes.map((_, n) => String(servings[n] ?? 1)).join(','), via: via ?? 'self' } });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenTop title="Before you start" fallback="/(tabs)" />
      <FlowStep index={3} total={4} title="Here is the plan" subtitle={`About ${minutes} min${dishes.length > 1 ? ' with everything going at once' : ''}.`}>
        {dishes.length === 0 ? <Notice tone="warn">No dishes were chosen. Go back and pick them again.</Notice> : null}
        <Section title="You are making">
          {dishes.map((x, n) => (
            <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
              <Ionicons name="restaurant-outline" size={18} color={colors.accent} />
              <Text style={[k.strong, { flex: 1 }]}>{x.name}</Text>
              <Text style={k.muted}>{servings[n] ?? 1} {(servings[n] ?? 1) === 1 ? 'portion' : 'portions'}</Text>
            </View>
          ))}
        </Section>
        <Section title="Utensils you will need">
          {utensils.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {utensils.map((u) => (
                <View key={u} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }}>
                  <Text style={{ color: colors.text, fontSize: 13.5 }}>{u}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={k.muted}>Nothing special: a pan, a pot and a knife will do.</Text>
          )}
        </Section>
        {anyLoss ? (
          <Section title="What you lose without the missing items">
            {losses.flatMap((l) => [
              ...l.a.skips.map((s) => (
                <Text key={`${l.dish.id}-${s.name}`} style={[k.body, { marginTop: 4 }]}>
                  <Text style={k.strong}>{s.name}</Text> ({l.dish.name}): {s.loses}
                </Text>
              )),
              ...l.a.swaps.map((s) => (
                <Text key={`${l.dish.id}-${s.name}`} style={[k.body, { marginTop: 4 }]}>
                  <Text style={k.strong}>{s.name}</Text> ({l.dish.name}): use {s.use.toLowerCase()} instead. The taste will be a little different.
                </Text>
              )),
            ])}
          </Section>
        ) : (
          <Text style={[type.small, { color: colors.muted, marginTop: 10 }]}>You have everything, so nothing is lost.</Text>
        )}
        <GradientButton title="Let's start cooking" onPress={start} disabled={dishes.length === 0} style={{ marginTop: 22 }} />
      </FlowStep>
    </SafeAreaView>
  );
}
