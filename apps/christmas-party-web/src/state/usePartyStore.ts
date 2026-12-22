import { createContext, useContext, useSyncExternalStore } from 'react';
import { PartyStore, type PartySnapshot } from './partyStore';

export const PartyStoreContext = createContext<PartyStore | null>(null);

/** Returns the party store instance (stable for the lifetime of the provider). */
export function usePartyStoreInstance(): PartyStore {
  const store = useContext(PartyStoreContext);
  if (!store) throw new Error('usePartyStoreInstance must be used inside <PartyStoreContext.Provider>');
  return store;
}

/** Subscribes to the UI snapshot (changes only when UI-relevant state changes). */
export function usePartySnapshot(): PartySnapshot {
  const store = usePartyStoreInstance();
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

/** Selector variant: re-renders only if the selected value changes (by reference/primitive). */
export function usePartySelector<T>(selector: (snapshot: PartySnapshot) => T): T {
  const store = usePartyStoreInstance();
  return useSyncExternalStore(
    store.subscribe,
    () => selector(store.getSnapshot()),
    () => selector(store.getSnapshot())
  );
}
