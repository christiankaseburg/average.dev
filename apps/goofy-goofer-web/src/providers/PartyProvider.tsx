import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  clearReconnect,
  hostParty as hostPartyRequest,
  joinPartyById,
  loadReconnect,
  reconnectParty,
  saveReconnect,
  type PartyRoom,
} from '../network/colyseusClient';
import { settingsStore } from '../settings/settingsStore';
import { usePartyStoreInstance } from '../state/usePartyStore';
import { toaster } from '../ui/toaster';
import { PartyActionsContext, type ConnectResult, type PartyActions } from './partyActionsContext';

export function describeError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function showError(description: string): void {
  toaster.create({ title: 'Oops!', description, type: 'error' });
}

/**
 * Owns the party lifecycle: host / join / reconnect / leave. Must be rendered inside the router
 * and the `PartyStoreContext` provider.
 */
export function PartyProvider({ children }: { children: ReactNode }) {
  const store = usePartyStoreInstance();
  const navigate = useNavigate();
  const inflight = useRef(new Map<string, Promise<ConnectResult>>());

  useEffect(() => store.onToast((message) => showError(message)), [store]);

  const adopt = useCallback(
    (room: PartyRoom): void => {
      store.attach(room);
      saveReconnect(room.roomId, store.reconnectionToken ?? room.reconnectionToken);
    },
    [store],
  );

  const hostParty = useCallback(
    async (lobbyName: string): Promise<boolean> => {
      const playerName = settingsStore.get().playerName.trim();
      if (!playerName) {
        showError('Please enter your name first.');
        return false;
      }
      try {
        const room = await hostPartyRequest({ playerName, lobbyName: lobbyName.trim() || undefined });
        adopt(room);
        navigate(`/party/${room.roomId}`);
        return true;
      } catch (error) {
        showError(describeError(error, 'Could not host a party. Is the server running?'));
        return false;
      }
    },
    [adopt, navigate],
  );

  const joinParty = useCallback(
    async (roomId: string): Promise<boolean> => {
      const playerName = settingsStore.get().playerName.trim();
      if (!playerName) {
        showError('Please enter your name first.');
        return false;
      }
      try {
        adopt(await joinPartyById(roomId, { playerName }));
        navigate(`/party/${roomId}`);
        return true;
      } catch (error) {
        showError(describeError(error, 'Could not join that party. It may be full or already playing.'));
        return false;
      }
    },
    [adopt, navigate],
  );

  const connectToParty = useCallback(
    (roomId: string): Promise<ConnectResult> => {
      const current = store.getSnapshot();
      const alreadyHere = current.roomId === roomId && (current.status === 'connected' || current.endedReason);
      if (alreadyHere) return Promise.resolve('connected');

      const pending = inflight.current.get(roomId);
      if (pending) return pending;

      const run = async (): Promise<ConnectResult> => {
        const stored = loadReconnect(roomId);
        if (stored) {
          try {
            adopt(await reconnectParty(stored.token));
            return 'connected';
          } catch {
            clearReconnect();
          }
        }
        const playerName = settingsStore.get().playerName.trim();
        if (!playerName) return 'needs-name';
        try {
          adopt(await joinPartyById(roomId, { playerName }));
          return 'connected';
        } catch (error) {
          showError(describeError(error, 'That party is no longer available.'));
          return 'failed';
        }
      };

      const promise = run().finally(() => inflight.current.delete(roomId));
      inflight.current.set(roomId, promise);
      return promise;
    },
    [adopt, store],
  );

  const leaveParty = useCallback(async (): Promise<void> => {
    clearReconnect();
    await store.leave();
    navigate('/');
  }, [navigate, store]);

  const actions = useMemo<PartyActions>(
    () => ({ hostParty, joinParty, connectToParty, leaveParty }),
    [hostParty, joinParty, connectToParty, leaveParty],
  );

  return <PartyActionsContext.Provider value={actions}>{children}</PartyActionsContext.Provider>;
}
