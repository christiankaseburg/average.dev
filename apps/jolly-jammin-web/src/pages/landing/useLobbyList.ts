import type { LobbySummary } from '@average.dev/jolly-jammin-shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchLobbies, fetchServerHealth } from '../../network/colyseusClient';

export const LOBBY_POLL_MS = 3000;

export type LobbyListState =
  | { status: 'loading' }
  | { status: 'ready'; lobbies: LobbySummary[] }
  | { status: 'error'; serverReachable: boolean };

export interface LobbyListResult {
  state: LobbyListState;
  refreshing: boolean;
  refresh: () => void;
}

async function isServerReachable(signal: AbortSignal): Promise<boolean> {
  try {
    await fetchServerHealth(signal);
    return true;
  } catch {
    return false;
  }
}

/** Polls the lobby list every few seconds, cancelling in-flight requests on unmount. */
export function useLobbyList(intervalMs: number = LOBBY_POLL_MS): LobbyListResult {
  const [state, setState] = useState<LobbyListState>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const refreshRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | null = null;
    let requestId = 0;

    const poll = async (manual = false): Promise<void> => {
      if (timer) clearTimeout(timer);
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      requestId += 1;
      const myId = requestId;
      if (manual) setRefreshing(true);

      try {
        const lobbies = await fetchLobbies(signal);
        if (!stopped && !signal.aborted && myId === requestId) {
          setState({ status: 'ready', lobbies });
        }
      } catch {
        if (stopped || signal.aborted || myId !== requestId) return;
        const serverReachable = await isServerReachable(signal);
        if (!stopped && !signal.aborted && myId === requestId) {
          setState({ status: 'error', serverReachable });
        }
      } finally {
        if (!stopped && myId === requestId) {
          if (manual) setRefreshing(false);
          timer = setTimeout(() => void poll(false), intervalMs);
        }
      }
    };

    refreshRef.current = () => {
      if (!stopped) void poll(true);
    };
    void poll(false);
    return () => {
      stopped = true;
      refreshRef.current = () => undefined;
      if (timer) clearTimeout(timer);
      controller?.abort();
    };
  }, [intervalMs]);

  const refresh = useCallback(() => refreshRef.current(), []);
  return { state, refreshing, refresh };
}
