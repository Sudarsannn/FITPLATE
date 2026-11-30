import { useSyncExternalStore } from 'react';

/** A one-off message to show on the next screen (for example "Your account is deleted successfully" on the login page). */
let current: string | null = null;
const listeners = new Set<() => void>();

export function setFlash(message: string | null): void {
  current = message;
  listeners.forEach((l) => l());
}

export function useFlash(): string | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
}
