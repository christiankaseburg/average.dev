import { TransformBuffer } from '../state/transformBuffer';
import '@testing-library/jest-dom/vitest';
import { ChakraProvider } from '@chakra-ui/react';
import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import {
  PartyActionsContext,
  type PartyActions,
} from '../providers/partyActionsContext';
import {
  INITIAL_SNAPSHOT,
  type PartySnapshot,
  type PartyStore,
  type PlayerView,
} from '../state/partyStore';
import { PartyStoreContext } from '../state/usePartyStore';
import { system } from '../theme';

/* jsdom lacks a few browser APIs that Chakra / zag-js touch. */
if (typeof window !== 'undefined') {
  if (!window.matchMedia) {
    window.matchMedia = (query: string): MediaQueryList =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
      }) as MediaQueryList;
  }
  if (!('ResizeObserver' in window)) {
    class ResizeObserverStub {
      observe(): void {
        /* noop */
      }
      unobserve(): void {
        /* noop */
      }
      disconnect(): void {
        /* noop */
      }
    }
    (window as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;
  }
  if (!Element.prototype.scrollTo) Element.prototype.scrollTo = () => undefined;
}

export function makePlayer(overrides: Partial<PlayerView> = {}): PlayerView {
  return {
    sessionId: 's1',
    name: 'Alice',
    characterId: '',
    isReady: false,
    isLeader: false,
    connected: true,
    connectionHealth: 'healthy',
    assetsLoaded: false,
    active: true,
    joinOrder: 0,
    progress: 0,
    ...overrides,
  };
}

export function makeSnapshot(overrides: Partial<PartySnapshot> = {}): PartySnapshot {
  const base: PartySnapshot = { ...INITIAL_SNAPSHOT, status: 'connected', roomId: 'room1', selfSessionId: 's1' };
  const merged: PartySnapshot = { ...base, ...overrides };
  const self = merged.players.find((p) => p.sessionId === merged.selfSessionId) ?? null;
  return { ...merged, self, isLeader: Boolean(self?.isLeader) };
}

export type TestStore = PartyStore & { setSnapshot: (next: PartySnapshot) => void };

/** Minimal `PartyStore` stand-in: a mutable snapshot plus spy actions. No sockets. */
export function createTestStore(initial: PartySnapshot = makeSnapshot()): TestStore {
  let snapshot = initial;
  const listeners = new Set<() => void>();
  const store = {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    onToast: () => () => undefined,
    onGameEvent: () => () => undefined,
    reconnectionToken: 'token',
    transforms: new TransformBuffer(),
    attach: vi.fn(),
    detach: vi.fn(),
    leave: vi.fn(async () => undefined),
    selectCharacter: vi.fn(),
    setReady: vi.fn(),
    setMode: vi.fn(),
    setGameSetting: vi.fn(),
    startParty: vi.fn(),
    tryAgain: vi.fn(),
    setAutoRetry: vi.fn(),
    kickPlayer: vi.fn(),
    transferLeader: vi.fn(),
    disbandParty: vi.fn(),
    endGame: vi.fn(),
    pauseGame: vi.fn(),
    resumeGame: vi.fn(),
    returnToLobby: vi.fn(),
    reportAssetsLoaded: vi.fn(),
    setSnapshot: (next: PartySnapshot) => {
      snapshot = next;
      listeners.forEach((l) => l());
    },
  };
  return store as unknown as TestStore;
}

export function createTestActions(overrides: Partial<PartyActions> = {}): PartyActions {
  return {
    hostParty: vi.fn(async () => true),
    joinParty: vi.fn(async () => true),
    connectToParty: vi.fn(async () => 'connected' as const),
    leaveParty: vi.fn(async () => undefined),
    ...overrides,
  };
}

export function renderWithChakra(ui: ReactElement): RenderResult {
  return render(<ChakraProvider value={system}>{ui}</ChakraProvider>);
}

export interface ProviderOptions {
  store?: TestStore;
  actions?: PartyActions;
  route?: string;
}

/** Chakra + router + store + party actions, for containers. */
export function renderWithProviders(
  ui: ReactElement,
  { store = createTestStore(), actions = createTestActions(), route = '/' }: ProviderOptions = {},
): RenderResult & { store: TestStore; actions: PartyActions } {
  const wrapper = (children: ReactNode): ReactElement => (
    <ChakraProvider value={system}>
      <PartyStoreContext.Provider value={store}>
        <PartyActionsContext.Provider value={actions}>
          <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
        </PartyActionsContext.Provider>
      </PartyStoreContext.Provider>
    </ChakraProvider>
  );
  const result = render(wrapper(ui));
  return Object.assign(result, { store, actions });
}
