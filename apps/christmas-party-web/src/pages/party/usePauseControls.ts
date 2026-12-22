import { useCallback } from 'react';
import type { PartySnapshot } from '../../state/partyStore';
import { usePartyStoreInstance } from '../../state/usePartyStore';

export function canPause(snapshot: Pick<PartySnapshot, 'phase' | 'pause'>): boolean {
  const inRound = snapshot.phase === 'countdown' || snapshot.phase === 'playing';
  return inRound && !snapshot.pause.paused && snapshot.pause.resumeCountdown <= 0;
}

export function isSelfPauser(snapshot: Pick<PartySnapshot, 'pause' | 'selfSessionId'>): boolean {
  return snapshot.pause.paused && snapshot.pause.pausedBySessionId === snapshot.selfSessionId;
}

/** True when keyboard shortcuts should be ignored because the user is typing. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/** Returns a stable callback that pauses the game when pausing is currently allowed. */
export function usePauseRequest(): () => void {
  const store = usePartyStoreInstance();
  return useCallback(() => {
    if (canPause(store.getSnapshot())) store.pauseGame();
  }, [store]);
}
