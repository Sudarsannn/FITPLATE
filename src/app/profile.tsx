import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmDeleteData } from '../components/ConfirmDeleteData';
import { FadeIn, Glass, GradientButton, PressableScale, TopGlow } from '../components/ui';
import { useAccountPhoto } from '../lib/accountPhoto';
import { setFlash } from '../lib/flash';
import { useStore } from '../lib/store';
import { syncStatusLine } from '../services/userSession';
import { IconBadge } from '../components/Icon';
import { colors, type } from '../theme';

// `asTab` is set by the Profile tab of the new shell: no back button, and room
// at the bottom for the floating tab bar.
export function ProfileScreen({ asTab = false }: { asTab?: boolean }) {
  const { profile, signOut, deleteMyData, deleteMyAccount, resetDemo, user, favourites, cloud, syncError } = useStore();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmAccount, setConfirmAccount] = useState(false);
  const canDelete = Boolean(user && !user.guest && cloud);
  const photo = useAccountPhoto();
  const shownPhoto = photo ?? user?.photo ?? null;
  return (
    <SafeAreaView edges={asTab ? ['top'] : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopGlow color={colors.violet} />
      <View style={styles.top}>
        {asTab ? (
          <View style={{ width: 40 }} />
        ) : (
          <PressableScale onPress={() => router.back()} style={styles.back} accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </PressableScale>
        )}
        <Text style={[type.h2, { color: colors.text }]}>Profile</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: asTab ? 150 : 60 }}>
        <FadeIn i={0}>
          <View style={{ alignItems: 'center', marginBottom: 18 }}>
            <PressableScale onPress={() => router.push('/account')} accessibilityLabel="Edit your name, photo and contact details">
              <View style={styles.avatar}>
                {shownPhoto ? (
                  <Image source={{ uri: shownPhoto }} referrerPolicy="no-referrer" style={{ width: 78, height: 78, borderRadius: 39 }} />
                ) : (
                  <Text style={{ color: colors.text, fontSize: 34, fontWeight: '900' }}>{(profile.name || 'F')[0].toUpperCase()}</Text>
                )}
              </View>
              <View style={{ position: 'absolute', right: -2, bottom: -2, width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="pencil" size={14} color="#06210F" />
              </View>
            </PressableScale>
            <Text style={[type.h1, { color: colors.text, marginTop: 10 }]}>{profile.name || 'Guest'}</Text>
            <Text style={{ color: colors.muted }}>
              {user?.guest ? 'Demo mode · not signed in' : user?.email ? `Signed in with Google · ${user.email}` : 'Signed in with Google'}
            </Text>
            <Text style={[type.small, styles.sync, { color: cloud && syncError ? colors.warn : colors.muted }]} accessibilityRole="text">
              {syncStatusLine(Boolean(user && !user.guest), cloud, syncError)}
            </Text>
          </View>
        </FadeIn>

        <FadeIn i={1}>
          <PressableScale onPress={() => router.push('/profile-edit')} accessibilityLabel="Profile: edit your goals, diet, body, health and targets" scaleTo={0.98}>
            <Glass style={styles.linkRow}>
              <IconBadge name="person-outline" color={colors.accent} size={42} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '800' }}>Profile</Text>
                <Text style={[type.small, { color: colors.muted }]}>Goals, diet, body, health, targets and cooking</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Glass>
          </PressableScale>
        </FadeIn>

        <FadeIn i={3}>
          <Glass style={{ marginTop: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <IconBadge name="heart-outline" color={colors.bad} size={36} />
              <Text style={{ color: colors.text, fontWeight: '800' }}>{favourites.length} saved dishes</Text>
            </View>
            <Text style={[type.small, { color: colors.muted, marginTop: 4 }]}>Find them under Cook → Saved.</Text>
          </Glass>
        </FadeIn>

        <FadeIn i={4}>
          <PressableScale onPress={() => router.push('/basket')} accessibilityLabel="Your shopping lists" style={{ marginTop: 14 }}>
            <Glass style={styles.linkRow}>
              <IconBadge name="cart-outline" color={colors.accent} size={42} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '800' }}>Shopping lists</Text>
                <Text style={[type.small, { color: colors.muted }]}>Pick brands and packs, buy online or at the shop</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Glass>
          </PressableScale>
          <PressableScale onPress={() => router.push('/settings')} accessibilityLabel="Settings" style={{ marginTop: 14 }}>
            <Glass style={styles.linkRow}>
              <IconBadge name="settings-outline" color={colors.muted} size={42} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '800' }}>Settings</Text>
                <Text style={[type.small, { color: colors.muted }]}>Units, notifications, export, privacy and about</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Glass>
          </PressableScale>
          <PressableScale onPress={() => router.push('/your-data')} accessibilityLabel="Your data: what we save and where" style={{ marginTop: 14 }}>
            <Glass style={styles.linkRow}>
              <IconBadge name="lock-closed-outline" color={colors.blue} size={42} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '800' }}>Your data</Text>
                <Text style={[type.small, { color: colors.muted }]}>What we save, where it lives, and your choices</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Glass>
          </PressableScale>
        </FadeIn>

        <View style={{ gap: 10, marginTop: 24 }}>
          {/* Only guests can restore the sample week; a real account never gets sample data. */}
          {user?.guest ? (
            <GradientButton
              title="Reset demo data"
              variant="glass"
              onPress={() =>
                Alert.alert('Reset demo data?', 'This restores the sample week and clears your logs on this device.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Reset', style: 'destructive', onPress: resetDemo },
                ])
              }
            />
          ) : null}
          <GradientButton
            title="Sign out"
            variant="glass"
            onPress={async () => {
              await signOut();
              router.replace('/welcome');
            }}
          />
          {canDelete ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete my data"
              accessibilityHint="Permanently deletes everything FitPlate saved for your account"
              onPress={() => setConfirmDelete(true)}
              style={({ pressed }) => [styles.danger, pressed && { opacity: 0.7 }]}
            >
              <Ionicons name="trash-outline" size={18} color={colors.bad} />
              <Text style={styles.dangerText}>Delete my data</Text>
            </Pressable>
          ) : null}
          {canDelete ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete my account"
              accessibilityHint="Deletes your data and your FitPlate sign-in"
              onPress={() => setConfirmAccount(true)}
              style={({ pressed }) => [styles.danger, pressed && { opacity: 0.7 }]}
            >
              <Ionicons name="person-remove-outline" size={18} color={colors.bad} />
              <Text style={styles.dangerText}>Delete my account</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={[type.small, { color: colors.faint, textAlign: 'center', marginTop: 20 }]}>
          FitPlate demo · nutrition and prices are estimates, not medical advice.
        </Text>
      </ScrollView>
      <ConfirmDeleteData
        visible={confirmDelete}
        onConfirm={deleteMyData}
        onCancel={() => setConfirmDelete(false)}
        onDone={() => {
          setConfirmDelete(false);
          setFlash('Your data is deleted');
          router.replace('/welcome');
        }}
      />
      <ConfirmDeleteData
        account
        visible={confirmAccount}
        onConfirm={async () => {
          await deleteMyAccount();
        }}
        onCancel={() => setConfirmAccount(false)}
        onDone={() => {
          setConfirmAccount(false);
          setFlash('Your account is deleted successfully');
          router.replace('/welcome');
        }}
      />
    </SafeAreaView>
  );
}

export default function Profile() {
  return <ProfileScreen />;
}

const styles = StyleSheet.create({
  limitInput: { width: 100, minHeight: 44, borderRadius: 10, backgroundColor: colors.cardAlt, color: colors.text, paddingHorizontal: 10, textAlign: 'right' },
  flagRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44, marginTop: 6 },
  answer: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, borderTopWidth: 1, borderTopColor: colors.border },
  answerTitle: { color: colors.text, fontWeight: '800', fontSize: 14.5 },
  answerSub: { color: colors.muted, fontSize: 12.5, marginTop: 2 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 6 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.accentDark, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.accent },
  label: { ...type.label, color: colors.muted, marginBottom: 10 },
  sync: { marginTop: 6, textAlign: 'center', paddingHorizontal: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  danger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,107,107,0.45)',
    backgroundColor: 'rgba(255,107,107,0.08)',
  },
  dangerText: { color: colors.bad, fontSize: 16, fontWeight: '800', letterSpacing: 0.2 },
});
