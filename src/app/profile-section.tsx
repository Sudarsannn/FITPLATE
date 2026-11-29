import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconBadge } from '../components/Icon';
import { FadeIn, Glass, PressableScale } from '../components/ui';
import { featureFlags } from '../config/featureFlags';
import { useReminders } from '../lib/useReminders';
import { useStore } from '../lib/store';
import { useTargets } from '../lib/useTargets';
import { amountLabel } from '../services/dayNutrition';
import { DOCTOR_LINE } from '../services/healthLimits';
import { showBeginnerTips } from '../services/kitchen';
import { colors, type } from '../theme';

const TITLES: Record<string, string> = { targets: 'Targets and health limits', cooking: 'Cooking and reminders' };

/** One section of "Edit your profile" (review 29 Nov, section 3): targets and personal flags, or cooking and reminders. */
export default function ProfileSection() {
  const { section } = useLocalSearchParams<{ section?: string }>();
  const { privateFlags, setPrivateFlag, profile, settings, updateSettings } = useStore();
  const reminders = useReminders();
  const { goal: targets, energy, micros, health, sodium } = useTargets();
  const saveLimit = (key: 'waterMl' | 'sodiumMg', text: string) => {
    const v = Number(text.replace(/[^0-9.]/g, ''));
    updateSettings({ doctorLimits: { ...settings.doctorLimits, [key]: v > 0 ? Math.round(v) : null } });
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <PressableScale onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} style={styles.back} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </PressableScale>
        <Text style={[type.h2, { color: colors.text }]}>{TITLES[section ?? ''] ?? 'Edit'}</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60 }}>
        {section === 'cooking' ? (
          <>
        <FadeIn i={2}>
          <Glass style={{ marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconBadge name="moon-outline" color={colors.violet} size={42} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '800' }}>Breakfast & batch-cook nudges</Text>
              <Text style={[type.small, { color: colors.muted }]}>Night-before prep reminder, Sunday batch-cook reminder. More in Settings.</Text>
            </View>
            <Switch
              accessibilityLabel="Breakfast and batch-cook nudges"
              value={profile.breakfastReminder}
              onValueChange={(v) => {
                reminders.change({ cookPrep: v }).catch(() => {});
              }}
              trackColor={{ true: colors.accent, false: '#333' }}
              thumbColor="#fff"
            />
          </Glass>
        </FadeIn>

        <FadeIn i={2}>
          <Glass style={{ marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconBadge name="bulb-outline" color={colors.warn} size={42} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '800' }}>Beginner tips while cooking</Text>
              <Text style={[type.small, { color: colors.muted }]}>Extra tips on each step. On for beginner cooks; change your level under Kitchen.</Text>
            </View>
            <Switch
              value={showBeginnerTips(profile.level, settings.featureToggles)}
              onValueChange={(v) => updateSettings({ featureToggles: { ...settings.featureToggles, beginnerTips: v } })}
              trackColor={{ true: colors.accent, false: '#333' }}
              thumbColor="#fff"
              accessibilityLabel="Beginner tips while cooking"
            />
          </Glass>
          {featureFlags.deskBreak ? (
            <Glass style={{ marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <IconBadge name="body-outline" color={colors.blue} size={42} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '800' }}>Desk breaks</Text>
                <Text style={[type.small, { color: colors.muted }]}>On weekdays 10 am to 6 pm, Today suggests one short desk stretch.</Text>
              </View>
              <Switch
                value={settings.featureToggles.deskBreak === true}
                onValueChange={(v) => updateSettings({ featureToggles: { ...settings.featureToggles, deskBreak: v } })}
                trackColor={{ true: colors.accent, false: '#333' }}
                thumbColor="#fff"
                accessibilityLabel="Desk breaks"
              />
            </Glass>
          ) : null}
        </FadeIn>
          </>
        ) : (
          <>
          <FadeIn i={1}>
            <Glass style={{ marginTop: 14 }}>
              <Text style={styles.label}>Your daily targets</Text>
              <Text style={{ color: colors.text, fontWeight: '800' }}>
                {targets.kcal} kcal · {targets.protein} g protein
              </Text>
              <Text style={[type.small, { color: colors.muted, marginTop: 2 }]}>
                {energy.source === 'formula'
                  ? 'An estimate from your age, height, weight, activity and goal (Mifflin-St Jeor). Not medical advice.'
                  : energy.note ?? 'A general starting point for your goal.'}
              </Text>
              {micros.some((m) => m.value != null) ? (
                <Text style={[type.small, { color: colors.muted, marginTop: 8 }]}>
                  {micros
                    .filter((m) => m.value != null && ['iron', 'calcium', 'zinc', 'vitamin-c', 'vitamin-d'].includes(m.id))
                    .map((m) => `${m.name} ${amountLabel(m.value as number, m.unit)}`)
                    .join(' · ')}
                  {'\n'}From ICMR-NIN figures as the research found them (some not yet confirmed from the source).
                </Text>
              ) : null}
              {health.needsDoctor ? (
                <Text style={[type.small, { color: colors.warn, marginTop: 8 }]}>
                  {DOCTOR_LINE}. For {health.names.join(', ')} the research leaves limits to your doctor, so FitPlate pushes no higher water target.
                </Text>
              ) : null}
              {sodium ? (
                <Text style={[type.small, { color: colors.muted, marginTop: 6 }]}>
                  Sodium limit {sodium.mg} mg a day ({sodium.source === 'doctor' ? 'from your doctor' : `researched for ${health.sodium?.from.join(', ')}`}).
                </Text>
              ) : null}
              <Text style={[styles.label, { marginTop: 12 }]}>Your doctor&apos;s limits (optional)</Text>
              <Text style={[type.small, { color: colors.muted }]}>If your doctor gave you a number, enter it. It replaces the app&apos;s number. Leave blank to use the app&apos;s.</Text>
              <View style={styles.flagRow}>
                <Text style={{ color: colors.text, flex: 1 }}>Water (ml a day)</Text>
                <TextInput
                  key={`w${settings.doctorLimits?.waterMl ?? ''}`}
                  defaultValue={settings.doctorLimits?.waterMl ? String(settings.doctorLimits.waterMl) : ''}
                  onEndEditing={(e) => saveLimit('waterMl', e.nativeEvent.text)}
                  keyboardType="number-pad"
                  placeholder="none"
                  placeholderTextColor={colors.faint}
                  style={styles.limitInput}
                  accessibilityLabel="Doctor's water limit in millilitres"
                />
              </View>
              <View style={styles.flagRow}>
                <Text style={{ color: colors.text, flex: 1 }}>Sodium (mg a day)</Text>
                <TextInput
                  key={`s${settings.doctorLimits?.sodiumMg ?? ''}`}
                  defaultValue={settings.doctorLimits?.sodiumMg ? String(settings.doctorLimits.sodiumMg) : ''}
                  onEndEditing={(e) => saveLimit('sodiumMg', e.nativeEvent.text)}
                  keyboardType="number-pad"
                  placeholder="none"
                  placeholderTextColor={colors.faint}
                  style={styles.limitInput}
                  accessibilityLabel="Doctor's sodium limit in milligrams"
                />
              </View>
              <View style={styles.flagRow}>
                <Text style={{ color: colors.text, flex: 1 }}>I am pregnant</Text>
                <Switch value={Boolean(privateFlags.pregnant)} onValueChange={(v) => setPrivateFlag('pregnant', v)} trackColor={{ true: colors.accent, false: '#333' }} thumbColor="#fff" accessibilityLabel="I am pregnant" />
              </View>
              <View style={styles.flagRow}>
                <Text style={{ color: colors.text, flex: 1 }}>I am breastfeeding</Text>
                <Switch value={Boolean(privateFlags.lactating)} onValueChange={(v) => setPrivateFlag('lactating', v)} trackColor={{ true: colors.accent, false: '#333' }} thumbColor="#fff" accessibilityLabel="I am breastfeeding" />
              </View>
              <Text style={[type.small, { color: colors.faint }]}>Private to you. These only change your targets.</Text>
            </Glass>
          </FadeIn>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8 },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
  label: { color: colors.muted, fontWeight: '800', fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 4 },
  flagRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  limitInput: { width: 90, color: colors.text, textAlign: 'right', borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 4, fontSize: 15 },
});
