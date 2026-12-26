import type { Client } from 'colyseus';
import { describe, expect, it, vi } from 'vitest';
import { PalisadeRoom } from './PalisadeRoom';

function createMockClient(sessionId: string): Client {
  return { sessionId } as Client;
}

function createTestableRoom(): {
  room: PalisadeRoom;
  disconnectSpy: ReturnType<typeof vi.fn>;
  setMetadataSpy: ReturnType<typeof vi.fn>;
} {
  const room = new PalisadeRoom();
  const disconnectSpy = vi.fn().mockResolvedValue(undefined);
  const setMetadataSpy = vi.fn().mockResolvedValue(undefined);

  room.setMetadata = setMetadataSpy;
  room.disconnect = disconnectSpy;
  room.setPatchRate = vi.fn();

  return { room, disconnectSpy, setMetadataSpy };
}

describe('PalisadeRoom', () => {
  it('initializes room state with autoDispose enabled and sanitized game name', () => {
    const { room, setMetadataSpy } = createTestableRoom();

    room.onCreate({ gameName: '  Iron  Gate  ' });

    expect(room.autoDispose).toBe(true);
    expect(room.state.gameName).toBe('Iron Gate');
    expect(room.state.players.size).toBe(0);
    expect(setMetadataSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        gameName: 'Iron Gate',
        playerCount: 0,
      })
    );
  });

  it('spawns joining players as distinct boxes and sets the first player as host', () => {
    const { room } = createTestableRoom();
    room.onCreate({ gameName: 'Test Keep' });

    const alice = createMockClient('sess-1');
    const bob = createMockClient('sess-2');
    room.onJoin(alice, { playerName: 'Alice' });
    room.onJoin(bob, { playerName: 'Bob' });

    expect(room.state.players.size).toBe(2);
    expect(room.state.hostSessionId).toBe('sess-1');

    const aliceState = room.state.players.get('sess-1');
    const bobState = room.state.players.get('sess-2');
    expect(aliceState?.name).toBe('Alice');
    expect(bobState?.name).toBe('Bob');
    expect(aliceState?.color).not.toBe(bobState?.color);
    expect(aliceState?.x !== bobState?.x || aliceState?.z !== bobState?.z).toBe(true);
  });

  it('reassigns host when host leaves while other players remain', async () => {
    const { room, disconnectSpy } = createTestableRoom();
    room.onCreate({});

    room.onJoin(createMockClient('sess-1'), { playerName: 'Alice' });
    room.onJoin(createMockClient('sess-2'), { playerName: 'Bob' });

    await room.onLeave(createMockClient('sess-1'));

    expect(room.state.players.size).toBe(1);
    expect(room.state.hostSessionId).toBe('sess-2');
    expect(disconnectSpy).not.toHaveBeenCalled();
  });

  it('destroys the room when the last player leaves', async () => {
    const { room, disconnectSpy } = createTestableRoom();
    room.onCreate({});

    room.onJoin(createMockClient('sess-1'), { playerName: 'Alice' });
    await room.onLeave(createMockClient('sess-1'));

    expect(room.state.players.size).toBe(0);
    expect(room.state.hostSessionId).toBe('');
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
  });
});
