import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, type } from '../../theme';

const STEPS = ['Working out your calorie and protein targets', 'Choosing foods for your goals and diet', 'Picking exercises that suit you', 'Setting up your reminders and kitchen', 'Getting your first day ready'];

/** The last screen of setup (review 29 Nov, 2.7): a short animated "personalising" page while the answers become targets and picks. */
export function Personalising({ onDone }: { onDone: () => void }) {
  const [shown, setShown] = useState(1);
  const spin = useSharedValue(0);
  useEffect(() => {
    spin.value = withRepeat(withTiming(360, { duration: 1600, easing: Easing.linear }), -1, false);
  }, [spin]);
  useEffect(() => {
    if (shown > STEPS.length) {
      const t = setTimeout(onDone, 500);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setShown((n) => n + 1), 700);
    return () => clearTimeout(t);
  }, [shown, onDone]);
  const ring = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, padding: 28, justifyContent: 'center' }}>
      <Animated.View entering={FadeIn.duration(500)} style={{ alignItems: 'center' }}>
        <Animated.View style={ring}>
          <Ionicons name="sync-circle" size={84} color={colors.accent} />
        </Animated.View>
        <Text style={[type.h1, { color: colors.text, marginTop: 18, textAlign: 'center' }]}>Personalising FitPlate for you</Text>
      </Animated.View>
      <View style={{ marginTop: 32, gap: 14 }}>
        {STEPS.slice(0, shown).map((t, i) => (
          <Animated.View key={t} entering={FadeInDown.duration(350)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Ionicons name={i < shown - 1 || shown > STEPS.length ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={colors.accent} />
            <Text style={{ color: colors.text, fontSize: 15, flex: 1 }}>{t}</Text>
          </Animated.View>
        ))}
      </View>
    </SafeAreaView>
  );
}
