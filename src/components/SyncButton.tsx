import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { colors } from '../theme';
import { PressableScale } from './ui';

/** A round refresh button whose icon spins while `busy`, so it is obvious something is happening. */
export function SyncButton({ busy, onPress, label = 'Sync my past orders' }: { busy: boolean; onPress: () => void; label?: string }) {
  const turn = useSharedValue(0);
  useEffect(() => {
    if (busy) turn.value = withRepeat(withTiming(360, { duration: 900, easing: Easing.linear }), -1, false);
    else {
      cancelAnimation(turn);
      turn.value = withTiming(0, { duration: 200 });
    }
  }, [busy, turn]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  return (
    <PressableScale onPress={onPress} disabled={busy} accessibilityLabel={busy ? 'Syncing' : label} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' }}>
      <Animated.View style={spin}>
        <Ionicons name="sync" size={20} color={busy ? colors.accent : colors.text} />
      </Animated.View>
    </PressableScale>
  );
}
