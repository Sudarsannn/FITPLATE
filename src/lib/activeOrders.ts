import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

/** An order placed online that has not arrived yet, shown as a small floating ETA while the person keeps cooking. */
export type ActiveOrder = {
  id: string;
  /** Where it was ordered, for the label. */
  vendor: string;
  /** What is coming ("Ingredients", "Chicken biryani"). */
  label: string;
  placedAt: number;
  /** Minutes from placedAt until it arrives; null while the vendor has not said. */
  etaMin: number | null;
  /** True when etaMin was read from the vendor, false for a rough guess. */
  live: boolean;
  /** The vendor's order id, when the app can ask for its status. */
  orderId?: string;
  /** Which Swiggy service to ask. */
  service?: 'im' | 'food';
};

const KEY = 'fitplate.activeOrders';
let list: ActiveOrder[] = [];
let loaded = false;
const listeners = new Set<() => void>();

const emit = () => {
  listeners.forEach((l) => l());
  AsyncStorage.setItem(KEY, JSON.stringify(list)).catch(() => {});
};

async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as ActiveOrder[]) : [];
    // Anything older than 3 hours has long since arrived.
    const fresh = saved.filter((o) => Date.now() - o.placedAt < 3 * 3600_000);
    list = [...fresh, ...list.filter((o) => !fresh.some((f) => f.id === o.id))];
    listeners.forEach((l) => l());
  } catch {
    // start empty
  }
}

export function addActiveOrder(o: ActiveOrder): void {
  list = [...list.filter((x) => x.id !== o.id), o];
  emit();
}
export function updateActiveOrder(id: string, patch: Partial<ActiveOrder>): void {
  list = list.map((o) => (o.id === id ? { ...o, ...patch } : o));
  emit();
}
export function removeActiveOrder(id: string): void {
  list = list.filter((o) => o.id !== id);
  emit();
}

export function useActiveOrders(): ActiveOrder[] {
  useEffect(() => {
    void load();
  }, []);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => list,
    () => list,
  );
}

/** Minutes left (never below 0), or null when no ETA is known. */
export function minutesLeft(o: Pick<ActiveOrder, 'placedAt' | 'etaMin'>, now: number): number | null {
  if (o.etaMin == null) return null;
  return Math.max(0, Math.ceil((o.placedAt + o.etaMin * 60_000 - now) / 60_000));
}
