import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import { colors, type } from '../../theme';

const STEPS = ['Working out your calorie and protein targets', 'Choosing foods for your goals and diet', 'Picking exercises that suit you', 'Setting up your reminders and kitchen', 'Getting your first day ready'];
const SIZE = 230;
const DOTS = 14;

/** A ring of gradient arcs that spins; `reverse` spins the other way. */
function Ring({ radius, width, dash, duration, reverse, from, to, id }: { radius: number; width: number; dash: string; duration: number; reverse?: boolean; from: string; to: string; id: string }) {
  const spin = useSharedValue(0);
  useEffect(() => {
    spin.value = withRepeat(withTiming(reverse ? -360 : 360, { duration, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(spin);
  }, [spin, duration, reverse]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));
  return (
    <Animated.View style={[{ position: 'absolute', width: SIZE, height: SIZE }, style]}>
      <Svg width={SIZE} height={SIZE}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
        </Defs>
        <Circle cx={SIZE / 2} cy={SIZE / 2} r={radius} stroke={`url(#${id})`} strokeWidth={width} strokeDasharray={dash} strokeLinecap="round" fill="none" />
      </Svg>
    </Animated.View>
  );
}

/** One dot that drifts out from the core and fades, offset in time and angle so they form a pulsing burst. */
function Spark({ n }: { n: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay((n * 2400) / DOTS, withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) }), -1, false));
    return () => cancelAnimation(t);
  }, [t, n]);
  const angle = (n / DOTS) * Math.PI * 2;
  const style = useAnimatedStyle(() => ({
    opacity: 1 - t.value,
    transform: [{ translateX: Math.cos(angle) * (30 + t.value * 100) }, { translateY: Math.sin(angle) * (30 + t.value * 100) }, { scale: 1 - t.value * 0.6 }],
  }));
  return <Animated.View style={[{ position: 'absolute', width: 6, height: 6, borderRadius: 3, backgroundColor: n % 2 ? colors.blue : colors.accent }, style]} />;
}

/** A glowing core that breathes. */
function Core() {
  const pulse = useSharedValue(0);
  useEffect(() => {
    pulse.value = withRepeat(withSequence(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 900, easing: Easing.inOut(Easing.quad) })), -1, false);
    return () => cancelAnimation(pulse);
  }, [pulse]);
  const glow = useAnimatedStyle(() => ({ opacity: 0.25 + pulse.value * 0.35, transform: [{ scale: 1 + pulse.value * 0.35 }] }));
  const core = useAnimatedStyle(() => ({ transform: [{ scale: 0.92 + pulse.value * 0.12 }] }));
  return (
    <>
      <Animated.View style={[{ position: 'absolute', width: 120, height: 120, borderRadius: 60, backgroundColor: colors.accent }, glow]} />
      <Animated.View style={[{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.bg, borderWidth: 2, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' }, core]}>
        <Ionicons name="nutrition" size={28} color={colors.accent} />
      </Animated.View>
    </>
  );
}

/** The last screen of setup: a glowing, counter-rotating "personalising" scene while the answers become targets and picks. */
export function Personalising({ onDone }: { onDone: () => void }) {
  const [shown, setShown] = useState(1);
  useEffect(() => {
    if (shown > STEPS.length) {
      const t = setTimeout(onDone, 600);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setShown((n) => n + 1), 900);
    return () => clearTimeout(t);
  }, [shown, onDone]);
  const pct = Math.min(100, Math.round(((shown - 1) / STEPS.length) * 100));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, padding: 28, justifyContent: 'center' }}>
      <Animated.View entering={FadeIn.duration(500)} style={{ alignItems: 'center' }}>
        <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
          <Ring id="r1" radius={108} width={3} dash="60 22" duration={6000} from={colors.accent} to={colors.blue} />
          <Ring id="r2" radius={88} width={2} dash="4 10" duration={9000} reverse from={colors.violet} to={colors.accent} />
          <Ring id="r3" radius={68} width={4} dash="120 40" duration={4200} from={colors.blue} to={colors.violet} />
          {Array.from({ length: DOTS }, (_, n) => (
            <Spark key={n} n={n} />
          ))}
          <Core />
        </View>
        <Text style={{ color: colors.accent, fontWeight: '900', fontSize: 34, marginTop: 14, letterSpacing: 1 }}>{pct}%</Text>
        <Text style={[type.h1, { color: colors.text, marginTop: 6, textAlign: 'center' }]}>Building your plan</Text>
      </Animated.View>
      <View style={{ marginTop: 28, gap: 12 }}>
        {STEPS.slice(0, shown).map((t, i) => {
          const done = i < shown - 1 || shown > STEPS.length;
          return (
            <Animated.View key={t} entering={FadeInDown.duration(350)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Ionicons name={done ? 'checkmark-circle' : 'radio-button-on'} size={22} color={done ? colors.accent : colors.blue} />
              <Text style={{ color: done ? colors.text : colors.muted, fontSize: 15, flex: 1 }}>{t}</Text>
            </Animated.View>
          );
        })}
      </View>
    </SafeAreaView>
  );
}
