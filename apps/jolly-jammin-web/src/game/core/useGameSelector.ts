import { useSyncExternalStore } from 'react';
import type { PartySnapshot } from '../../state/partyStore';
import { useGameRuntime } from './runtime';

/**
 * Selector hook for use INSIDE the canvas (the party-store React context is not forwarded into
 * R3F, so we go through the runtime's store). Return primitives (or stable references) only.
 */
export function useGameSelector<T>(selector: (snapshot: PartySnapshot) => T): T {
  const { store } = useGameRuntime();
  return useSyncExternalStore(
    store.subscribe,
    () => selector(store.getSnapshot()),
    () => selector(store.getSnapshot()),
  );
}
