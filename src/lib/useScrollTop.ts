import { useEffect, useRef } from 'react';
import type { ScrollView } from 'react-native';

/** A ref for a ScrollView that jumps back to the very top whenever `key` changes (a new step or page of the same screen). */
export function useScrollTop(key: string | number) {
  const ref = useRef<ScrollView>(null);
  useEffect(() => {
    ref.current?.scrollTo({ y: 0, animated: false });
  }, [key]);
  return ref;
}
