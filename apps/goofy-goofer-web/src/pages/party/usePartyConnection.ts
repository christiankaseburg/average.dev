import { useCallback, useEffect, useState } from 'react';
import { usePartyActions } from '../../providers/partyActionsContext';

export type PartyConnectionState = 'connecting' | 'ready' | 'needs-name' | 'failed';

/** Connects (or reconnects) to the party in the URL. `retry` re-runs the attempt, e.g. after a name was entered. */
export function usePartyConnection(roomId: string): { state: PartyConnectionState; retry: () => void } {
  const { connectToParty } = usePartyActions();
  const [state, setState] = useState<PartyConnectionState>('connecting');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState('connecting');
    void connectToParty(roomId).then((result) => {
      if (cancelled) return;
      setState(result === 'connected' ? 'ready' : result);
    });
    return () => {
      cancelled = true;
    };
  }, [roomId, connectToParty, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, retry };
}
