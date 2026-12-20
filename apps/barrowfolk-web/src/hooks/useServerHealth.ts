import { useCallback, useEffect, useReducer, useRef } from 'react';
import type { HealthResponse } from '@average.dev/barrowfolk-shared';
import { fetchServerHealth } from '../network/colyseusClient';

export type ServerHealthStatus = 'loading' | 'online' | 'offline';

interface ServerHealthState {
  status: ServerHealthStatus;
  health: HealthResponse | null;
  error: string | null;
}

type ServerHealthAction =
  | { type: 'FETCH_STARTED' }
  | { type: 'FETCH_SUCCEEDED'; payload: HealthResponse }
  | { type: 'FETCH_FAILED'; payload: string };

const initialState: ServerHealthState = {
  status: 'loading',
  health: null,
  error: null,
};

function serverHealthReducer(
  state: ServerHealthState,
  action: ServerHealthAction
): ServerHealthState {
  switch (action.type) {
    case 'FETCH_STARTED':
      return { ...state, status: 'loading', error: null };
    case 'FETCH_SUCCEEDED':
      return { status: 'online', health: action.payload, error: null };
    case 'FETCH_FAILED':
      return { status: 'offline', health: null, error: action.payload };
    default:
      return state;
  }
}

export interface UseServerHealthResult extends ServerHealthState {
  refresh: () => void;
}

export function useServerHealth(): UseServerHealthResult {
  const [state, dispatch] = useReducer(serverHealthReducer, initialState);
  const abortRef = useRef<AbortController | null>(null);

  const checkHealth = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    dispatch({ type: 'FETCH_STARTED' });

    try {
      const health = await fetchServerHealth(controller.signal);
      if (!controller.signal.aborted) {
        dispatch({ type: 'FETCH_SUCCEEDED', payload: health });
      }
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      const message =
        err instanceof Error ? err.message : 'Unable to reach Barrowfolk API';
      dispatch({ type: 'FETCH_FAILED', payload: message });
    }
  }, []);

  useEffect(() => {
    void checkHealth();
    return () => {
      abortRef.current?.abort();
    };
  }, [checkHealth]);

  const refresh = useCallback(() => {
    void checkHealth();
  }, [checkHealth]);

  return { ...state, refresh };
}
