import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { isLoginReturn } from '../services/vendors/liveSwiggy';
import { colors, type } from '../theme';

/**
 * Swiggy sign-in inside the app (phone number, OTP). When Swiggy sends you to its return page, the app catches
 * that address itself and finishes the connection, so there is nothing to copy and paste. Phone app only.
 */
export function SwiggyLogin({ url, onReturn, onClose }: { url: string | null; onReturn: (returnUrl: string) => void; onClose: () => void }) {
  return (
    <Modal visible={!!url} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14 }}>
          <Text style={[type.h2, { color: colors.text }]}>Sign in to Swiggy</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
        </View>
        {url ? (
          <WebView
            source={{ uri: url }}
            style={{ flex: 1 }}
            onShouldStartLoadWithRequest={(req) => {
              if (isLoginReturn(req.url)) {
                onReturn(req.url);
                return false;
              }
              return true;
            }}
            onNavigationStateChange={(s) => {
              // Some platforms report the redirect only here.
              if (isLoginReturn(s.url)) onReturn(s.url);
            }}
          />
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}
