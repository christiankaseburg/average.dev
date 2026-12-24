import { ChakraProvider } from '@chakra-ui/react';
import { act, render, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { settingsStore } from '../settings/settingsStore';
import * as client from '../network/colyseusClient';
import { makeSnapshot, createTestStore } from '../test/testUtils';
import { PartyStoreContext } from '../state/usePartyStore';
import { system } from '../theme';
import { PartyProvider } from './PartyProvider';
import { usePartyActions, type PartyActions } from './partyActionsContext';

vi.mock('../network/colyseusClient', () => ({
  hostParty: vi.fn(),
  joinPartyById: vi.fn(),
  reconnectParty: vi.fn(),
  loadReconnect: vi.fn(),
  saveReconnect: vi.fn(),
  clearReconnect: vi.fn(),
}));

const room = { roomId: 'abc', reconnectionToken: 'tok' } as unknown as client.PartyRoom;

let actions: PartyActions;
let location: string;

function Probe() {
  actions = usePartyActions();
  location = useLocation().pathname;
  return null;
}

function setup(store = createTestStore()) {
  render(
    <ChakraProvider value={system}>
      <PartyStoreContext.Provider value={store}>
        <MemoryRouter>
          <PartyProvider>
            <Probe />
          </PartyProvider>
        </MemoryRouter>
      </PartyStoreContext.Provider>
    </ChakraProvider>,
  );
  return store;
}

beforeEach(() => {
  vi.mocked(client.hostParty).mockReset().mockResolvedValue(room);
  vi.mocked(client.joinPartyById).mockReset().mockResolvedValue(room);
  vi.mocked(client.reconnectParty).mockReset().mockResolvedValue(room);
  vi.mocked(client.loadReconnect).mockReset().mockReturnValue(null);
  vi.mocked(client.saveReconnect).mockReset();
  vi.mocked(client.clearReconnect).mockReset();
  localStorage.clear();
  settingsStore.update({ playerName: 'Ann' });
});

describe('PartyProvider', () => {
  it('hosts: attaches the store, saves the reconnect token and navigates', async () => {
    const store = setup();
    let ok = false;
    await act(async () => {
      ok = await actions.hostParty("Ann's Party");
    });
    expect(ok).toBe(true);
    expect(client.hostParty).toHaveBeenCalledWith({ playerName: 'Ann', lobbyName: "Ann's Party" });
    expect(store.attach).toHaveBeenCalledWith(room);
    expect(client.saveReconnect).toHaveBeenCalledWith('abc', 'token');
    expect(location).toBe('/party/abc');
  });

  it('does not host without a name', async () => {
    settingsStore.update({ playerName: '' });
    setup();
    let ok = true;
    await act(async () => {
      ok = await actions.hostParty('x');
    });
    expect(ok).toBe(false);
    expect(client.hostParty).not.toHaveBeenCalled();
  });

  it('joins by id and navigates; reports failures', async () => {
    const store = setup();
    await act(async () => {
      await actions.joinParty('abc');
    });
    expect(client.joinPartyById).toHaveBeenCalledWith('abc', { playerName: 'Ann' });
    expect(store.attach).toHaveBeenCalled();
    expect(location).toBe('/party/abc');

    vi.mocked(client.joinPartyById).mockRejectedValueOnce(new Error('Room is full'));
    let ok = true;
    await act(async () => {
      ok = await actions.joinParty('zzz');
    });
    expect(ok).toBe(false);
  });

  it('connectToParty prefers the saved reconnect token', async () => {
    vi.mocked(client.loadReconnect).mockReturnValue({ roomId: 'abc', token: 'old', savedAt: Date.now() });
    const store = setup();
    let result = '';
    await act(async () => {
      result = await actions.connectToParty('abc');
    });
    expect(result).toBe('connected');
    expect(client.reconnectParty).toHaveBeenCalledWith('old');
    expect(client.joinPartyById).not.toHaveBeenCalled();
    expect(store.attach).toHaveBeenCalled();
  });

  it('connectToParty falls back to joining when reconnect fails', async () => {
    vi.mocked(client.loadReconnect).mockReturnValue({ roomId: 'abc', token: 'old', savedAt: Date.now() });
    vi.mocked(client.reconnectParty).mockRejectedValue(new Error('expired'));
    setup();
    let result = '';
    await act(async () => {
      result = await actions.connectToParty('abc');
    });
    expect(client.clearReconnect).toHaveBeenCalled();
    expect(client.joinPartyById).toHaveBeenCalledWith('abc', { playerName: 'Ann' });
    expect(result).toBe('connected');
  });

  it('connectToParty needs a name when there is no token', async () => {
    settingsStore.update({ playerName: '' });
    setup();
    let result = '';
    await act(async () => {
      result = await actions.connectToParty('abc');
    });
    expect(result).toBe('needs-name');
  });

  it('connectToParty fails when the room cannot be joined', async () => {
    vi.mocked(client.joinPartyById).mockRejectedValue(new Error('gone'));
    setup();
    let result = '';
    await act(async () => {
      result = await actions.connectToParty('abc');
    });
    expect(result).toBe('failed');
  });

  it('connectToParty reuses the live connection and de-duplicates concurrent calls', async () => {
    const live = createTestStore(makeSnapshot({ roomId: 'abc', status: 'connected' }));
    setup(live);
    await act(async () => {
      expect(await actions.connectToParty('abc')).toBe('connected');
    });
    expect(client.joinPartyById).not.toHaveBeenCalled();

    const fresh = createTestStore(makeSnapshot({ roomId: '', status: 'idle' }));
    setup(fresh);
    await act(async () => {
      await Promise.all([actions.connectToParty('abc'), actions.connectToParty('abc')]);
    });
    await waitFor(() => expect(client.joinPartyById).toHaveBeenCalledTimes(1));
  });

  it('leaves: clears the token, leaves the room and goes home', async () => {
    const store = setup();
    await act(async () => {
      await actions.joinParty('abc');
    });
    await act(async () => {
      await actions.leaveParty();
    });
    expect(client.clearReconnect).toHaveBeenCalled();
    expect(store.leave).toHaveBeenCalled();
    expect(location).toBe('/');
  });
});
