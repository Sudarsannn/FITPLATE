import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '../theme';

/** A glass banner that drops in from the top, stays a few seconds, then lifts away. */
export function Toast({ message, onHide, ms = 4500 }: { message: string | null; onHide: () => void; ms?: number }) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onHide, ms);
    return () => clearTimeout(t);
  }, [message, onHide, ms]);
  if (!message) return null;
  return (
    <SafeAreaView pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0 }}>
      <Animated.View entering={FadeInUp.duration(420).springify().damping(16)} exiting={FadeOutUp.duration(280)} style={{ marginHorizontal: 18, marginTop: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 18, backgroundColor: 'rgba(16,28,22,0.92)', borderWidth: 1, borderColor: 'rgba(61,220,132,0.55)', shadowColor: colors.accent, shadowOpacity: 0.35, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 8 }}>
          <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="checkmark" size={20} color="#06210F" />
          </View>
          <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15, flex: 1 }}>{message}</Text>
        </View>
      </Animated.View>
    </SafeAreaView>
  );
}
