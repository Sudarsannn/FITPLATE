import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeIn } from 'react-native-reanimated';

import { useEffect } from 'react';
import { InteractionManager } from 'react-native';

import { useServerResearch } from '../lib/researchLoader';
import { loadAiDishes } from '../services/ai/store';
import { syncSharedDishes } from '../services/ai/shared';
import { AiJobBar } from '../components/AiJobBar';
import { OrderEtaBar } from '../components/OrderEtaBar';
import { ErrorScreen } from '../components/ErrorScreen';
import { StoreProvider, useStore } from '../lib/store';
import { shouldReturnToLogin } from '../services/authGuard';
import { colors } from '../theme';

/** Signed out and not a guest: always show the login page. */
function AuthGuard() {
  const { user, ready } = useStore();
  const segments = useSegments();
  const router = useRouter();
  const back = shouldReturnToLogin(user, ready, segments);
  useEffect(() => {
    if (back) router.replace('/welcome');
  }, [back, router]);
  return null;
}

export default function RootLayout() {
  useServerResearch();
  useEffect(() => {
    // Not needed for the first screen: wait until the first screen has finished drawing and animating.
    const task = InteractionManager.runAfterInteractions(() => {
      loadAiDishes().then(() => syncSharedDishes());
    });
    return () => task.cancel();
  }, []);
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <StoreProvider>
        <StatusBar style="light" />
        <AuthGuard />
        <Stack
          // Every screen's content eases in as the screen slides in, so no screen appears abruptly.
          screenLayout={({ children }) => (
            <Animated.View entering={FadeIn.duration(260)} style={{ flex: 1 }}>
              {children}
            </Animated.View>
          )}
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bg },
            animation: 'ios_from_right',
          }}
        >
          <Stack.Screen name="index" options={{ animation: 'fade' }} />
          <Stack.Screen name="welcome" options={{ animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
          <Stack.Screen name="survey" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen name="dish/[id]" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="recipe/[id]" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="cook/[id]" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
          <Stack.Screen name="done/[id]" options={{ animation: 'fade' }} />
          <Stack.Screen name="shop/[id]" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="profile" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="your-data" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="grocery" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="basket" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="checkout/instamart" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="checkout/track" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="steps/[id]" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="exercise/[id]" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="workout/[id]" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="balance" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="order-vs-make" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="meal/[id]" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="order-instead" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="multicook" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="create-dish" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="analyse" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="profile-edit" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="account" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="profile-section" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="connections" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="cook-summary" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="cart-flow" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="vendors" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="photo-credits" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="log" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.75, 1], sheetGrabberVisible: true, sheetCornerRadius: 28, contentStyle: { backgroundColor: colors.bgElevated } }} />
        </Stack>
        <AiJobBar />
        <OrderEtaBar />
      </StoreProvider>
    </GestureHandlerRootView>
  );
}

/** expo-router shows this when any screen throws, instead of a blank page. */
export function ErrorBoundary({ retry }: { error: Error; retry: () => Promise<void> }) {
  return <ErrorScreen title="Something went wrong" body="This screen hit a problem. Your saved data is not affected. Try again, or go back to Home." retry={() => void retry()} />;
}
