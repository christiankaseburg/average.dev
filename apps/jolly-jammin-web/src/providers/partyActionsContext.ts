import { createContext, useContext } from 'react';

export type ConnectResult = 'connected' | 'needs-name' | 'failed';

export interface PartyActions {
  /** Creates a party as leader, attaches the store and navigates to it. Resolves `true` on success. */
  hostParty: (lobbyName: string) => Promise<boolean>;
  /** Joins an existing party by room id, attaches the store and navigates to it. */
  joinParty: (roomId: string) => Promise<boolean>;
  /** Used by the party page: reuses the current connection, reconnects, or joins by id. */
  connectToParty: (roomId: string) => Promise<ConnectResult>;
  /** Leaves the party, clears the reconnect token and goes home. */
  leaveParty: () => Promise<void>;
}

export const PartyActionsContext = createContext<PartyActions | null>(null);

export function usePartyActions(): PartyActions {
  const actions = useContext(PartyActionsContext);
  if (!actions) throw new Error('usePartyActions must be used inside <PartyProvider>');
  return actions;
}
