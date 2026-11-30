import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

/** The profile picture the person chose on this device (it stays on the phone). Empty means use the Google photo or the initial. */
const KEY = 'fitplate.accountPhoto';
let uri: string | null = null;
let loaded = false;
const listeners = new Set<() => void>();

export async function loadAccountPhoto(): Promise<void> {
  if (loaded) return;
  loaded = true;
  try {
    uri = (await AsyncStorage.getItem(KEY)) || null;
    listeners.forEach((l) => l());
  } catch {
    // none saved
  }
}

export function setAccountPhoto(next: string | null): void {
  uri = next;
  listeners.forEach((l) => l());
  (next ? AsyncStorage.setItem(KEY, next) : AsyncStorage.removeItem(KEY)).catch(() => {});
}

export function useAccountPhoto(): string | null {
  useEffect(() => {
    void loadAccountPhoto();
  }, []);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => uri,
    () => null,
  );
}
