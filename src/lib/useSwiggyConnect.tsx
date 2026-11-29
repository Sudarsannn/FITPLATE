import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Platform } from 'react-native';

import { SwiggyLogin } from '../components/SwiggyLogin';
import { hostedAuthUrl, hostedFinish, hostedLogin } from '../services/vendors/liveSwiggy';
import type { InstamartApi, SwiggyFoodApi } from '../services/vendors/types';

/**
 * Connect Swiggy once, inside the app. Hosted server on a phone: the Swiggy sign-in opens in an in-app page, and the
 * return address is caught by the app (no copying). Computer server: the usual browser round trip. Web with the
 * hosted server: the address is pasted back (the browser can't be intercepted).
 */
export function useSwiggyConnect(which: 'im' | 'food', api: InstamartApi | SwiggyFoodApi, returnPath: string, onDone: () => void) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = async (): Promise<'opened' | 'paste' | 'done'> => {
    setError(null);
    if (hostedLogin()) {
      const r = await hostedAuthUrl(which);
      if (r.connected) {
        onDone();
        return 'done';
      }
      if (!r.authUrl) return 'done';
      if (Platform.OS === 'web') {
        window.open(r.authUrl, '_blank');
        return 'paste';
      }
      setUrl(r.authUrl);
      return 'opened';
    }
    const back = Platform.OS === 'web' ? window.location.href : Linking.createURL(returnPath);
    const target = api.connectUrl(back);
    if (!target) {
      onDone();
      return 'done';
    }
    if (Platform.OS === 'web') {
      window.location.href = target;
      return 'opened';
    }
    await WebBrowser.openAuthSessionAsync(target, back);
    onDone();
    return 'done';
  };

  const element = (
    <SwiggyLogin
      url={url}
      onClose={() => setUrl(null)}
      onReturn={(returnUrl) => {
        setUrl(null);
        hostedFinish(which, returnUrl)
          .then(onDone)
          .catch((e) => setError(e instanceof Error ? e.message : 'Swiggy didn’t accept that.'));
      }}
    />
  );
  return { start, element, error };
}
