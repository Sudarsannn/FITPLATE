import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GradientButton } from '../components/ui';
import { k, Notice, ScreenTop } from '../components/vendors/kit';
import { setAccountPhoto, useAccountPhoto } from '../lib/accountPhoto';
import { useStore } from '../lib/store';
import { colors, radius, type } from '../theme';

const input = { color: colors.text, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 12, marginTop: 6 } as const;

/** Opened from the round profile picture: only name, date of birth (optional), email, phone (optional) and photo. */
export default function Account() {
  const { profile, user, settings, updateProfile, updateSettings } = useStore();
  const photo = useAccountPhoto();
  const shown = photo ?? user?.photo ?? null;
  const acct = settings.account ?? {};
  const [name, setName] = useState(profile.name);
  const [dob, setDob] = useState(acct.dob ?? '');
  const [email, setEmail] = useState(acct.email ?? user?.email ?? '');
  const [phone, setPhone] = useState(acct.phone ?? '');
  const [msg, setMsg] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);

  const pick = async () => {
    setMsg(null);
    try {
      // Loaded when needed: a build made before this feature has no picker, and says so instead of crashing.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const IP = require('expo-image-picker') as typeof import('expo-image-picker');
      const perm = await IP.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return setMsg({ tone: 'warn', text: 'Allow photo access in your phone settings to choose a picture.' });
      const r = await IP.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6 });
      if (!r.canceled && r.assets[0]?.uri) setAccountPhoto(r.assets[0].uri);
    } catch {
      setMsg({ tone: 'warn', text: 'Choosing a photo needs the newest version of the app. Update the app and try again.' });
    }
  };

  const save = () => {
    const d = dob.trim();
    if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) return setMsg({ tone: 'warn', text: 'Write the date of birth as year-month-day, for example 1998-04-23, or leave it empty.' });
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) return setMsg({ tone: 'warn', text: 'That email address does not look right.' });
    if (!name.trim()) return setMsg({ tone: 'warn', text: 'Your name cannot be empty.' });
    updateProfile({ name: name.trim() });
    updateSettings({ account: { dob: d || undefined, email: email.trim() || undefined, phone: phone.trim() || undefined } });
    setMsg({ tone: 'ok', text: 'Saved.' });
    setTimeout(() => (router.canGoBack() ? router.back() : router.replace('/profile')), 600);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenTop title="Your details" fallback="/profile" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', marginBottom: 20 }}>
            <Pressable onPress={pick} accessibilityRole="button" accessibilityLabel="Change your photo">
              <View style={{ width: 104, height: 104, borderRadius: 52, backgroundColor: colors.accentDark, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.accent, overflow: 'hidden' }}>
                {shown ? <Image source={{ uri: shown }} referrerPolicy="no-referrer" style={{ width: 104, height: 104 }} /> : <Text style={{ color: colors.text, fontSize: 40, fontWeight: '900' }}>{(name || 'F')[0].toUpperCase()}</Text>}
              </View>
              <View style={{ position: 'absolute', right: -2, bottom: -2, width: 34, height: 34, borderRadius: 17, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="camera" size={18} color="#06210F" />
              </View>
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 18, marginTop: 12 }}>
              <Pressable onPress={pick} accessibilityRole="button">
                <Text style={{ color: colors.accent, fontWeight: '800' }}>Change photo</Text>
              </Pressable>
              {photo ? (
                <Pressable onPress={() => setAccountPhoto(null)} accessibilityRole="button">
                  <Text style={{ color: colors.muted, fontWeight: '800' }}>Remove</Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          <Text style={[type.label, { color: colors.muted }]}>NAME</Text>
          <TextInput value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={colors.muted} style={input} accessibilityLabel="Name" />
          <Text style={[type.label, { color: colors.muted, marginTop: 16 }]}>DATE OF BIRTH (OPTIONAL)</Text>
          <TextInput value={dob} onChangeText={setDob} placeholder="1998-04-23" placeholderTextColor={colors.muted} keyboardType="numbers-and-punctuation" maxLength={10} style={input} accessibilityLabel="Date of birth" />
          <Text style={[type.label, { color: colors.muted, marginTop: 16 }]}>EMAIL</Text>
          <TextInput value={email} onChangeText={setEmail} placeholder="you@example.com" placeholderTextColor={colors.muted} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} style={input} accessibilityLabel="Email" />
          <Text style={[k.muted, { marginTop: 4 }]}>This is the address FitPlate keeps for you. Your sign-in email stays the same.</Text>
          <Text style={[type.label, { color: colors.muted, marginTop: 16 }]}>PHONE NUMBER (OPTIONAL)</Text>
          <TextInput value={phone} onChangeText={setPhone} placeholder="+91 98765 43210" placeholderTextColor={colors.muted} keyboardType="phone-pad" style={input} accessibilityLabel="Phone number" />
          {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
          <GradientButton title="Save" onPress={save} style={{ marginTop: 20 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
