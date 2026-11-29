import { Text, View } from 'react-native';

import { featureFlags } from '../config/featureFlags';
import { getDish } from '../data/research';
import { useStore } from '../lib/store';
import { goalProgress, SAVINGS_GOALS, savingsSummary, type SavingsPeriod } from '../services/savings';
import { colors, type } from '../theme';
import { IconBadge } from './Icon';
import { Bar, Chip, Glass } from './ui';

const money = (n: number) => (n < 0 ? `-₹${-n}` : `₹${n}`);

function Col({ label, p }: { label: string; p: SavingsPeriod }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={[type.label, { color: colors.muted }]}>{label}</Text>
      <Text style={{ color: p.moneyInr < 0 ? colors.bad : colors.warn, fontSize: 22, fontWeight: '900', marginTop: 2 }}>{p.counted ? money(p.moneyInr) : '—'}</Text>
      <Text style={[type.small, { color: colors.muted }]}>{p.kcalLess != null ? `${p.kcalLess >= 0 ? '' : '+'}${Math.abs(p.kcalLess)} kcal ${p.kcalLess >= 0 ? 'lighter' : 'more'}` : 'no kcal data'}</Text>
    </View>
  );
}

/** Progress: money saved against ordering, and calories against the restaurant version, for today, 7 days and this month (flag `savingsDashboard`). */
export function SavingsCard() {
  const { days, settings, updateSettings } = useStore();
  if (!featureFlags.savingsDashboard) return null;
  const s = savingsSummary(days, (id) => getDish(id));
  const unpriced = s.month.unpriced;
  const goal = goalProgress(s.month.moneyInr, settings.savingsGoalInr);
  return (
    <Glass style={{ marginTop: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconBadge name="cash-outline" color={colors.warn} size={40} radius={14} />
        <View style={{ flex: 1 }}>
          <Text style={[type.h2, { color: colors.text }]}>Saved by cooking</Text>
          <Text style={[type.small, { color: colors.muted }]}>Order price minus ingredient cost, for meals you cooked.</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
        <Col label="TODAY" p={s.today} />
        <Col label="7 DAYS" p={s.week} />
        <Col label="THIS MONTH" p={s.month} />
      </View>
      <View style={{ marginTop: 14 }}>
        <Text style={[type.label, { color: colors.muted }]}>MONTHLY GOAL</Text>
        {goal ? (
          <>
            <View style={{ marginTop: 8 }}><Bar progress={goal.fraction} color={colors.warn} height={10} /></View>
            <Text style={[type.small, { color: colors.muted, marginTop: 6 }]}>{goal.leftInr === 0 ? 'Goal reached this month.' : `${money(goal.leftInr)} to go this month.`}</Text>
          </>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          {SAVINGS_GOALS.map((g) => (
            <Chip key={g} label={`₹${g}`} active={settings.savingsGoalInr === g} onPress={() => updateSettings({ savingsGoalInr: settings.savingsGoalInr === g ? 0 : g })} />
          ))}
        </View>
      </View>
      {unpriced ? <Text style={[type.small, { color: colors.faint, marginTop: 10 }]}>{unpriced} cooked meal{unpriced > 1 ? 's' : ''} this month left out: a price is not confirmed yet.</Text> : null}
    </Glass>
  );
}
