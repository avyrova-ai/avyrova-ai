"use client";

import { useCallback, useSyncExternalStore } from "react";

const preferenceEvent = "avyrova:session-preference";

export function useSessionPreference<T extends string>(
  key: string,
  fallback: T,
  isAllowed: (value: string) => value is T,
) {
  const subscribe = useCallback((notify: () => void) => {
    window.addEventListener(preferenceEvent, notify);
    return () => window.removeEventListener(preferenceEvent, notify);
  }, []);
  const getSnapshot = useCallback(() => {
    const value = window.sessionStorage.getItem(key);
    return value && isAllowed(value) ? value : fallback;
  }, [fallback, isAllowed, key]);
  const getServerSnapshot = useCallback(() => fallback, [fallback]);
  const value = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const setValue = useCallback(
    (next: T) => {
      window.sessionStorage.setItem(key, next);
      window.dispatchEvent(new Event(preferenceEvent));
    },
    [key],
  );
  return [value, setValue] as const;
}
