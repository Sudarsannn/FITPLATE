import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, interpolate, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { colors } from '../theme';

const S = 300; // scene size
const CYCLE = 12000; // one full loop: cooking, then lifting
const FOOD = [
  { c: '#FF6B4A', r: 15, dx: -70, amp: 190, ph: 0.0 }, // tomato
  { c: '#3DDC84', r: 12, dx: -30, amp: 230, ph: 0.06 }, // leaf
  { c: '#FFC857', r: 13, dx: 10, amp: 170, ph: 0.12 }, // pepper
  { c: '#F4F1DE', r: 10, dx: 45, amp: 210, ph: 0.04 }, // onion
  { c: '#FF8A3D', r: 14, dx: 75, amp: 180, ph: 0.1 }, // carrot
  { c: '#7BE0A6', r: 9, dx: -10, amp: 250, ph: 0.16 }, // herb
  { c: '#FF4D6D', r: 10, dx: 25, amp: 200, ph: 0.02 }, // chilli
];

/** One piece of food thrown up in slow motion and caught again, tumbling as it goes. */
function Piece({ t, item }: { t: SharedValue<number>; item: (typeof FOOD)[number] }) {
  const style = useAnimatedStyle(() => {
    // A toss takes the first 55% of the loop of the cooking scene; then the pieces wait in the pan.
    const p = Math.min(1, Math.max(0, ((t.value + item.ph) % 1) / 0.55));
    const y = -item.amp * 4 * p * (1 - p);
    return { transform: [{ translateX: item.dx * p }, { translateY: y }, { rotate: `${p * 540}deg` }], opacity: interpolate(p, [0, 0.05, 0.95, 1], [0.9, 1, 1, 0.9]) };
  });
  return <Animated.View style={[{ position: 'absolute', left: S / 2 - item.r, top: S * 0.62, width: item.r * 2, height: item.r * 2, borderRadius: item.r * 0.7, backgroundColor: item.c }, style]} />;
}

/** The pan: tilts back to launch, then forward to catch. */
function Pan({ t }: { t: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const p = t.value % 1;
    const angle = p < 0.12 ? interpolate(p, [0, 0.12], [-4, -16]) : p < 0.5 ? interpolate(p, [0.12, 0.5], [-16, 4]) : interpolate(p, [0.5, 1], [4, -4]);
    const lift = p < 0.5 ? -Math.sin((p / 0.5) * Math.PI) * 18 : 0;
    return { transform: [{ translateY: lift }, { rotate: `${angle}deg` }] };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: S * 0.6, width: S, height: 90 }, style]}>
      <Svg width={S} height={90}>
        <Rect x={S / 2 + 50} y={26} width={120} height={9} rx={4.5} fill="#5b7a72" />
        <Path d={`M ${S / 2 - 80} 22 Q ${S / 2 - 76} 66 ${S / 2 - 30} 70 L ${S / 2 + 30} 70 Q ${S / 2 + 76} 66 ${S / 2 + 80} 22 Z`} fill="#24403a" stroke="#3DDC84" strokeWidth={3} />
        <Ellipse cx={S / 2} cy={22} rx={80} ry={9} fill="#10201b" stroke="#7BE0A6" strokeWidth={2} />
      </Svg>
    </Animated.View>
  );
}

/** A barbell pressed overhead, slowly: plates, bar and a glow on the floor. No one is shown. */
function Barbell({ t }: { t: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: -70 * (0.5 - 0.5 * Math.cos(t.value * Math.PI * 2)) + 20 }] }));
  const glow = useAnimatedStyle(() => ({ opacity: 0.25 + 0.3 * (0.5 - 0.5 * Math.cos(t.value * Math.PI * 2)) }));
  return (
    <>
      <Animated.View style={[{ position: 'absolute', left: S / 2 - 90, top: S * 0.86, width: 180, height: 16, borderRadius: 8, backgroundColor: colors.accent }, glow]} />
      <Animated.View style={[{ position: 'absolute', left: 0, top: S * 0.42, width: S, height: 120 }, style]}>
        <Svg width={S} height={120}>
          <Rect x={30} y={56} width={S - 60} height={8} rx={4} fill="#9fb3ad" />
          {[0, 1].map((side) => {
            const x0 = side === 0 ? 38 : S - 38;
            const dir = side === 0 ? 1 : -1;
            return (
              <G key={side}>
                <Rect x={x0 - (dir === 1 ? 0 : 22)} y={20} width={22} height={80} rx={5} fill="#24403a" stroke="#3DDC84" strokeWidth={3} />
                <Rect x={x0 + dir * 22 - (dir === 1 ? 0 : 14)} y={30} width={14} height={60} rx={4} fill="#1d3a4a" stroke="#5AC8FA" strokeWidth={3} />
              </G>
            );
          })}
          <Circle cx={S / 2} cy={60} r={5} fill="#3DDC84" />
        </Svg>
      </Animated.View>
    </>
  );
}

/**
 * Login background (replaces the vegetable video): a slow-motion pan tossing vegetables, then a barbell press,
 * looping. Drawn with a handful of shapes, no video decoding, so it is light on a 4 GB phone. No faces anywhere.
 */
export function LoginBackdrop() {
  const loop = useSharedValue(0);
  const toss = useSharedValue(0);
  const lift = useSharedValue(0);
  useEffect(() => {
    loop.value = withRepeat(withTiming(1, { duration: CYCLE, easing: Easing.linear }), -1, false);
    toss.value = withRepeat(withTiming(1, { duration: 3600, easing: Easing.linear }), -1, false);
    lift.value = withRepeat(withTiming(1, { duration: 3600, easing: Easing.linear }), -1, false);
    return () => {
      cancelAnimation(loop);
      cancelAnimation(toss);
      cancelAnimation(lift);
    };
  }, [loop, toss, lift]);
  const sceneA = useAnimatedStyle(() => ({ opacity: interpolate(loop.value, [0, 0.04, 0.46, 0.5, 1], [0, 1, 1, 0, 0]) }));
  const sceneB = useAnimatedStyle(() => ({ opacity: interpolate(loop.value, [0, 0.5, 0.54, 0.96, 1], [0, 0, 1, 1, 0]) }));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={['#06140f', '#0b1f2a', colors.bg]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={{ position: 'absolute', top: '10%', left: 0, right: 0, alignItems: 'center' }}>
        <View style={{ width: S, height: S }}>
          <Animated.View style={[StyleSheet.absoluteFill, sceneA]}>
            {FOOD.map((f, n) => (
              <Piece key={n} t={toss} item={f} />
            ))}
            <Pan t={toss} />
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, sceneB]}>
            <Barbell t={lift} />
          </Animated.View>
        </View>
      </View>
      <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.65)']} start={{ x: 0, y: 0.35 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
    </View>
  );
}
