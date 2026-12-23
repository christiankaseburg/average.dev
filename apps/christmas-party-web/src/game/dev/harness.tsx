import { StrictMode, useEffect, useMemo, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { MESSAGE_TYPES, isMinigameId, type GameEvent, type PlayerInputPayload } from '@average.dev/christmas-party-shared';
import type { PartyRoom } from '../../network/colyseusClient';
import { settingsStore } from '../../settings/settingsStore';
import { PartyStore } from '../../state/partyStore';
import { PartyStoreContext, usePartySelector } from '../../state/usePartyStore';
import { GameView } from '../GameView';
import { MockServer } from './mockServer';

/**
 * DEV ONLY harness: `/harness.html?game=frosty_tiles|candy_cane_dash&quality=low|high&touch=on`.
 * Runs the real GameView against an in-browser mock of the server so the whole client can be
 * exercised without the API.
 */
const params = new URLSearchParams(window.location.search);
const requested = params.get('game') ?? 'frosty_tiles';
const gameId = isMinigameId(requested) ? requested : 'frosty_tiles';
const quality = params.get('quality');
const touch = params.get('touch');
settingsStore.update({
  quality: quality === 'low' || quality === 'high' ? quality : 'auto',
  touchControls: touch === 'on' || touch === 'off' ? touch : 'auto',
});

function createFakeRoom(server: MockServer): { room: PartyRoom; start: () => () => void } {
  let stateCb: (state: unknown) => void = () => undefined;
  const messageHandlers = new Map<string, (payload: unknown) => void>();
  const room = {
    roomId: 'harness',
    sessionId: server.selfId,
    state: null,
    reconnectionToken: '',
    onStateChange: (cb: (state: unknown) => void) => {
      stateCb = cb;
    },
    onMessage: (type: string, cb: (payload: unknown) => void) => {
      messageHandlers.set(type, cb);
    },
    onLeave: () => undefined,
    removeAllListeners: () => undefined,
    leave: () => Promise.resolve(0),
    send: (type: string, payload?: unknown) => {
      if (type === MESSAGE_TYPES.INPUT) server.setInput(payload as PlayerInputPayload);
      if (type === MESSAGE_TYPES.ASSETS_LOADED) server.assetsLoaded();
    },
  } as unknown as PartyRoom;

  const start = (): (() => void) => {
    const off = server.onEvent((event: GameEvent) => messageHandlers.get(MESSAGE_TYPES.GAME_EVENT)?.(event));
    const timer = setInterval(() => {
      server.tick(1 / 30);
      stateCb(server.buildState(1));
    }, 1000 / 30);
    return () => {
      clearInterval(timer);
      off();
    };
  };
  return { room, start };
}

function Overlay() {
  const phase = usePartySelector((s) => s.phase);
  const seconds = usePartySelector((s) => s.phaseSeconds);
  return (
    <div
      style={{
        position: 'fixed',
        top: 8,
        left: 8,
        padding: '4px 10px',
        borderRadius: 12,
        background: 'rgba(20,30,70,0.6)',
        color: '#fff',
        zIndex: 10,
        pointerEvents: 'none',
        fontSize: 14,
      }}
    >
      {gameId} · {phase}
      {phase === 'countdown' ? ` · ${seconds}` : ''} ·{' '}
      {gameId === 'downhill_sleigh'
        ? 'A/D or ←/→ steer, W/S tuck/brake, Space jump, E use power-up'
        : gameId === 'feast_square'
          ? 'WASD/arrows move, Space jump, Shift/J/E Sugar Dash'
          : 'WASD/arrows, Space jump, Shift/J/click push'}
    </div>
  );
}

function Harness() {
  const store = useMemo(() => new PartyStore(), []);
  const server = useMemo(() => new MockServer(gameId), []);
  const phase = usePhase(store);

  useEffect(() => {
    const { room, start } = createFakeRoom(server);
    store.attach(room);
    return start();
  }, [store, server]);

  return (
    <PartyStoreContext.Provider value={store}>
      <Overlay />
      {phase !== 'lobby' ? <GameView onPause={() => undefined} inputEnabled={phase === 'playing'} /> : null}
    </PartyStoreContext.Provider>
  );
}

function usePhase(store: PartyStore): string {
  return useSyncExternalStore(
    store.subscribe,
    () => store.getSnapshot().phase,
    () => store.getSnapshot().phase,
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <Harness />
  </StrictMode>,
);
