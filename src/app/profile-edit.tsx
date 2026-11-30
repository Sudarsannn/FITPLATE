import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconBadge } from '../components/Icon';
import { PAGE_TITLE, SURVEY_PAGES } from '../components/survey/SurveyFlow';
import { surveySummary } from '../components/survey/surveySummary';
import { ScreenTop } from '../components/vendors/kit';
import { FadeIn, Glass, PressableScale } from '../components/ui';
import { useStore } from '../lib/store';
import { useTargets } from '../lib/useTargets';
import { colors, type } from '../theme';

/** Everything you can change about yourself, in one place: the setup answers, targets and health limits, cooking. */
export default function ProfileEdit() {
  const { profile, sex, body, equipmentOwned } = useStore();
  const { goal: targets } = useTargets();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenTop title="Profile" fallback="/profile" />
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60 }}>
        <FadeIn i={0}>
          <Glass>
            <Text style={styles.label}>Edit your profile</Text>
            <Text style={[type.small, { color: colors.muted, marginBottom: 6 }]}>
              Target {targets.kcal} kcal and {targets.protein} g protein a day. Tap any line to change it.
            </Text>
            {SURVEY_PAGES.filter((pg) => pg !== 'name').map((pg) => (
              <PressableScale key={pg} onPress={() => router.push({ pathname: '/survey', params: { page: pg } })} style={styles.answer} scaleTo={0.98} accessibilityLabel={`Edit ${PAGE_TITLE[pg]}`}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.answerTitle}>{PAGE_TITLE[pg]}</Text>
                  <Text style={styles.answerSub} numberOfLines={1}>
                    {surveySummary(pg, profile, { ...body, sex }, equipmentOwned)}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
              </PressableScale>
            ))}
          </Glass>
        </FadeIn>
        <FadeIn i={1}>
          <Glass style={{ marginTop: 14 }}>
            <Text style={styles.label}>More to edit</Text>
            {(
              [
                ['targets', 'Targets and health limits', `${targets.kcal} kcal · ${targets.protein} g protein`, 'speedometer-outline'],
                ['cooking', 'Cooking and reminders', 'Tips, desk breaks, prep nudges', 'flame-outline'],
              ] as const
            ).map(([sec, title, sub, icon]) => (
              <PressableScale key={sec} onPress={() => router.push({ pathname: '/profile-section', params: { section: sec } })} style={styles.answer} scaleTo={0.98} accessibilityLabel={`Edit ${title}`}>
                <IconBadge name={icon} color={colors.accent} size={36} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.answerTitle}>{title}</Text>
                  <Text style={styles.answerSub} numberOfLines={1}>{sub}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
              </PressableScale>
            ))}
          </Glass>
        </FadeIn>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  answer: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, borderTopWidth: 1, borderTopColor: colors.border },
  answerTitle: { color: colors.text, fontWeight: '800', fontSize: 14.5 },
  answerSub: { color: colors.muted, fontSize: 12.5, marginTop: 2 },
  label: { ...type.label, color: colors.muted, marginBottom: 10 },
});
