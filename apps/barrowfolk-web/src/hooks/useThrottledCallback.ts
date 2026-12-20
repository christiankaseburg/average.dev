import { useCallback, useEffect, useRef } from 'react';

export function useThrottledCallback<T extends (...args: never[]) => void>(
  callback: T,
  delay: number
): (...args: Parameters<T>) => void {
  const lastRan = useRef<number>(0);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestCallback = useRef(callback);

  // Keep the callback reference fresh without resetting timers.
  useEffect(() => {
    latestCallback.current = callback;
  }, [callback]);

  // Clean up pending trailing calls on unmount.
  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  return useCallback(
    (...args: Parameters<T>) => {
      const now = Date.now();
      const remaining = delay - (now - lastRan.current);

      if (remaining <= 0) {
        // Enough time has passed: run immediately.
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
          timeoutRef.current = null;
        }
        lastRan.current = now;
        latestCallback.current(...args);
      } else {
        // Still inside the cooldown: schedule a trailing update to catch up.
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        timeoutRef.current = setTimeout(() => {
          lastRan.current = Date.now();
          timeoutRef.current = null;
          latestCallback.current(...args);
        }, remaining);
      }
    },
    [delay]
  );
}
