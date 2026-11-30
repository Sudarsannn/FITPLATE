import { Redirect } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';

import { useStore } from '../lib/store';
import { colors } from '../theme';

/** Entry: signed in goes to the app, everyone else to the login page (/welcome). */
export default function Entry() {
  const { user, ready, profile, guestOffer } = useStore();
  if (user && !ready) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.accent} size="large" />
        <Text style={{ color: colors.muted, marginTop: 14 }}>Getting things ready…</Text>
      </View>
    );
  }
  if (ready && user && guestOffer === 0) return <Redirect href={profile.onboarded ? '/(tabs)' : '/onboarding'} />;
  return <Redirect href="/welcome" />;
}
