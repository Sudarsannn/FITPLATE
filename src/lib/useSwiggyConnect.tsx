import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useRef, useState } from 'react';
import { Platform } from 'react-native';

import { SwiggyLogin } from '../components/SwiggyLogin';
import { hostedAuthUrl, hostedFinish, hostedLogin } from '../services/vendors/liveSwiggy';
import type { InstamartApi, SwiggyFoodApi } from '../services/vendors/types';

/**
 * Connect Swiggy once, inside the app. Hosted server on a phone: the Swiggy sign-in opens in an in-app page, and the
 * return address is caught by the app (no copying). Computer server: the usual browser round trip. Web with the
 * hosted server: the address is pasted back (the browser can't be intercepted).
 */
type Which = 'im' | 'food';
const OTHER: Record<Which, Which> = { im: 'food', food: 'im' };

/**
 * One "Swiggy" connection. Swiggy's server issues a separate login per service (Instamart and Food), so after the
 * first one finishes the second starts by itself in the same in-app page, which already holds the Swiggy session,
 * so no second OTP is expected. If the second step fails, the first stays connected.
 */
export function useSwiggyConnect(which: Which, api: InstamartApi | SwiggyFoodApi, returnPath: string, onDone: () => void) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const current = useRef<Which>(which);
  const second = useRef(false);

  const begin = async (id: Which): Promise<'opened' | 'paste' | 'done'> => {
    current.current = id;
    if (hostedLogin()) {
      const r = await hostedAuthUrl(id);
      if (r.connected || !r.authUrl) return second.current ? (onDone(), 'done') : begin2();
      if (Platform.OS === 'web') {
        window.open(r.authUrl, '_blank');
        return 'paste';
      }
      setUrl(r.authUrl);
      return 'opened';
    }
    const back = Platform.OS === 'web' ? window.location.href : Linking.createURL(returnPath);
    const target = id === which ? api.connectUrl(back) : null;
    if (!target) return second.current ? (onDone(), 'done') : begin2();
    if (Platform.OS === 'web') {
      window.location.assign(target);
      return 'opened';
    }
    await WebBrowser.openAuthSessionAsync(target, back);
    return second.current ? (onDone(), 'done') : begin2();
  };
  const begin2 = async (): Promise<'opened' | 'paste' | 'done'> => {
    second.current = true;
    try {
      return await begin(OTHER[which]);
    } catch {
      onDone();
      return 'done';
    }
  };

  const start = async (): Promise<'opened' | 'paste' | 'done'> => {
    setError(null);
    second.current = false;
    return begin(which);
  };

  const element = (
    <SwiggyLogin
      url={url}
      onClose={() => setUrl(null)}
      onReturn={(returnUrl) => {
        setUrl(null);
        const id = current.current;
        hostedFinish(id, returnUrl)
          .then(() => (second.current ? onDone() : void begin2()))
          .catch((e) => setError(e instanceof Error ? e.message : 'Swiggy didn’t accept that.'));
      }}
    />
  );
  return { start, element, error };
}
