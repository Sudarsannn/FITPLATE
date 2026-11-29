import { useCallback, useEffect, useRef, useState } from 'react';

import { getIngredient, ingredientAliases, researchIngredients } from '../data/research';
import { dueForSync, fromInstamart, syncPastOrders } from '../services/orderSync';
import { blinkitFetchOrders, blinkitStatus, blinkitSupported } from '../services/vendors/blinkit';
import { useStore } from './store';
import { useVendors } from './useVendors';

const nameOf = (id: string) => getIngredient(id)?.name;

/** Syncs past Blinkit and Instamart orders into what you have. Runs by itself when due (setup choice) and on the Sync button. */
export function useOrderSync() {
  const { settings, updateSettings, ready, user } = useStore();
  const { im, mode } = useVendors();
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const running = useRef(false);
  const [openedAt] = useState(() => Date.now());

  const sync = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setSyncing(true);
    setMessage(null);
    try {
      const fetchers: { name: string; run: () => Promise<ReturnType<typeof fromInstamart>[]> }[] = [];
      if (blinkitSupported() && (await blinkitStatus()).connected) fetchers.push({ name: 'Blinkit', run: () => blinkitFetchOrders() });
      if (mode === 'live' && (await im.status().catch(() => ({ connected: false }))).connected) fetchers.push({ name: 'Instamart', run: async () => (await im.getGroceryOrders()).map(fromInstamart) });
      if (fetchers.length === 0) {
        setMessage('Connect Blinkit or Swiggy Instamart first (Profile, Store connections).');
        return;
      }
      const r = await syncPastOrders({ fetchers, orders: settings.groceryOrders ?? [], pantry: settings.pantry ?? {}, imported: settings.groceryImported ?? [], ingredients: researchIngredients, aliases: ingredientAliases, nameOf });
      updateSettings({ groceryOrders: r.orders, groceryImported: r.imported, pantry: r.pantry, orderSync: { mode: settings.orderSync?.mode ?? 'off', lastAt: Date.now() } });
      setMessage(r.problems.length ? r.problems.join(' ') : r.added ? `${r.read} orders read, ${r.added} items added to your kitchen.` : 'Your kitchen is up to date.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not sync.');
    } finally {
      running.current = false;
      setSyncing(false);
    }
  }, [im, mode, settings, updateSettings]);

  const due = ready && !!user && dueForSync(settings.orderSync?.mode, settings.orderSync?.lastAt, openedAt);
  useEffect(() => {
    if (!due) return;
    const t = setTimeout(() => void sync(), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [due]);

  return { sync, syncing, message };
}
