import { useEffect, useState } from 'react';

function detectCoarsePointer(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(pointer: coarse)').matches;
}

/**
 * Shared reactive media-query hook detecting touch-primary (`pointer: coarse`) devices.
 * Replaces duplicate matchMedia checks across GameRoomContainer, MobileTouchOverlay,
 * and MobileLandscapeGate.
 */
export function useIsTouchDevice(): boolean {
  const [isTouch, setIsTouch] = useState<boolean>(detectCoarsePointer);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(pointer: coarse)');
    const handleChange = (): void => setIsTouch(mq.matches);
    handleChange();
    mq.addEventListener?.('change', handleChange);
    return () => mq.removeEventListener?.('change', handleChange);
  }, []);

  return isTouch;
}
