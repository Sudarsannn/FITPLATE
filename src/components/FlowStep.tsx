import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeInRight, FadeOutLeft } from 'react-native-reanimated';

import { colors, radius, type } from '../theme';
import { PressableScale } from './ui';

/**
 * One step of a guided flow, on its own screen. Remount it with a new `key` per step and it slides in from
 * the right while the old one fades out to the left. Dots show how far along you are.
 */
export function FlowStep({ index, total, title, subtitle, onBack, scrollKey, children }: { index: number; total: number; title: string; subtitle?: string; onBack?: () => void; /** Change this to jump back to the top (for example when the card inside changes). */ scrollKey?: string | number; children: ReactNode }) {
  const ref = useRef<ScrollView>(null);
  useEffect(() => {
    ref.current?.scrollTo({ y: 0, animated: false });
  }, [scrollKey]);
  return (
    <Animated.View entering={FadeInRight.duration(320)} exiting={FadeOutLeft.duration(200)} style={{ flex: 1 }}>
      <ScrollView ref={ref} contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          {onBack ? (
            <Pressable onPress={onBack} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back">
              <Ionicons name="chevron-back" size={24} color={colors.text} />
            </Pressable>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 6, flex: 1 }}>
            {Array.from({ length: total }, (_, i) => (
              <View key={i} style={{ height: 4, flex: 1, borderRadius: 2, backgroundColor: i <= index ? colors.accent : colors.border }} />
            ))}
          </View>
        </View>
        <Text style={[type.h1, { color: colors.text }]}>{title}</Text>
        {subtitle ? <Text style={[type.small, { color: colors.muted, marginTop: 4, marginBottom: 6 }]}>{subtitle}</Text> : null}
        <View style={{ marginTop: 12 }}>{children}</View>
      </ScrollView>
    </Animated.View>
  );
}

/** A big tappable option card that visibly reacts to the tap (scales down). */
export function ChoiceCard({ title, body, icon, onPress, tone }: { title: string; body?: string; icon?: keyof typeof Ionicons.glyphMap; onPress: () => void; tone?: 'primary' }) {
  return (
    <PressableScale onPress={onPress} scaleTo={0.97} accessibilityLabel={title} style={{ marginTop: 12, padding: 16, borderRadius: radius.lg, backgroundColor: colors.card, borderWidth: 1, borderColor: tone === 'primary' ? colors.accent : colors.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      {icon ? <Ionicons name={icon} size={26} color={tone === 'primary' ? colors.accent : colors.text} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontWeight: '800', fontSize: 16 }}>{title}</Text>
        {body ? <Text style={[type.small, { color: colors.muted, marginTop: 2 }]}>{body}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.muted} />
    </PressableScale>
  );
}
