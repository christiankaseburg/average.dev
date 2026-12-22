import type { LobbySummary } from '@average.dev/christmas-party-shared';
import { useEffect, useState } from 'react';
import { fetchLobbies, fetchServerHealth } from '../../network/colyseusClient';

export const LOBBY_POLL_MS = 3000;

export type LobbyListState =
  | { status: 'loading' }
  | { status: 'ready'; lobbies: LobbySummary[] }
  | { status: 'error'; serverReachable: boolean };

async function isServerReachable(signal: AbortSignal): Promise<boolean> {
  try {
    await fetchServerHealth(signal);
    return true;
  } catch {
    return false;
  }
}

/** Polls the lobby list every few seconds, cancelling in-flight requests on unmount. */
export function useLobbyList(intervalMs: number = LOBBY_POLL_MS): LobbyListState {
  const [state, setState] = useState<LobbyListState>({ status: 'loading' });

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | null = null;

    const poll = async (): Promise<void> => {
      controller = new AbortController();
      const { signal } = controller;
      try {
        const lobbies = await fetchLobbies(signal);
        if (!stopped) setState({ status: 'ready', lobbies });
      } catch {
        const serverReachable = stopped ? false : await isServerReachable(signal);
        if (!stopped) setState({ status: 'error', serverReachable });
      }
      if (!stopped) timer = setTimeout(() => void poll(), intervalMs);
    };

    void poll();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      controller?.abort();
    };
  }, [intervalMs]);

  return state;
}
