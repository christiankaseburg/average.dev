import { describe, expect, it, vi } from 'vitest';
import type { Client } from 'colyseus';
import { MESSAGE_TYPES } from '@average.dev/barrowfolk-shared';
import { BattleRoyaleRoom } from './BattleRoyaleRoom';

type MessageHandler = (client: Client, payload?: unknown) => void;

function createRoomHarness() {
  const room = new BattleRoyaleRoom();
  const handlers = new Map<string, MessageHandler>();

  const setMetadata = vi.fn().mockResolvedValue(undefined);
  const lock = vi.fn().mockResolvedValue(undefined);
  let simulationCallback: ((deltaTimeMs: number) => void) | null = null;

  vi.spyOn(room, 'setMetadata').mockImplementation(setMetadata);
  vi.spyOn(room, 'lock').mockImplementation(lock);
  vi.spyOn(room, 'setSimulationInterval').mockImplementation((cb) => {
    simulationCallback = cb;
  });
  vi.spyOn(room, 'onMessage').mockImplementation(((type: string, callback: MessageHandler) => {
    handlers.set(type, callback);
    return () => handlers.delete(type);
  }) as unknown as BattleRoyaleRoom['onMessage']);

  room.onCreate({ lobbyName: '  Iron Barrow  ', maxPlayers: 8 });

  return {
    room,
    handlers,
    setMetadata,
    lock,
    tick: (deltaTimeMs: number) => simulationCallback?.(deltaTimeMs),
  };
}

function makeClient(sessionId: string): Client {
  return { sessionId } as Client;
}

describe('BattleRoyaleRoom', () => {
  it('assigns the first player as host and records join system messages', () => {
    const { room } = createRoomHarness();
    const first = makeClient('session-1');
    const second = makeClient('session-2');

    room.onJoin(first, { playerName: '  Alden  ' });
    room.onJoin(second, { playerName: 'Rowan' });

    expect(room.state.lobbyName).toBe('Iron Barrow');
    expect(room.state.hostSessionId).toBe('session-1');
    expect(room.state.players.get('session-1')?.isHost).toBe(true);
    expect(room.state.players.get('session-1')?.name).toBe('Alden');
    expect(room.state.players.get('session-2')?.isHost).toBe(false);

    const texts = Array.from(room.state.messages).map((m) => m.text);
    expect(texts).toContain('Alden joined the lobby.');
    expect(texts).toContain('Rowan joined the lobby.');
  });

  it('handles string and object chat payloads and ignores empty messages', () => {
    const { room, handlers } = createRoomHarness();
    const client = makeClient('session-1');
    room.onJoin(client, { playerName: 'Alden' });

    const chatHandler = handlers.get(MESSAGE_TYPES.CHAT);
    expect(chatHandler).toBeDefined();

    chatHandler?.(client, '   ');
    chatHandler?.(client, '  Hello fighters!  ');
    chatHandler?.(client, { text: 'Ready for battle' });

    const playerMessages = Array.from(room.state.messages).filter(
      (m) => m.senderSessionId === 'session-1'
    );
    expect(playerMessages.map((m) => m.text)).toEqual([
      'Hello fighters!',
      'Ready for battle',
    ]);
    expect(playerMessages[0].senderName).toBe('Alden');
  });

  it('reassigns host and pushes system messages when the host leaves', () => {
    const { room } = createRoomHarness();
    const first = makeClient('session-1');
    const second = makeClient('session-2');

    room.onJoin(first, { playerName: 'Alden' });
    room.onJoin(second, { playerName: 'Rowan' });
    room.onLeave(first);

    expect(room.state.players.has('session-1')).toBe(false);
    expect(room.state.hostSessionId).toBe('session-2');
    expect(room.state.players.get('session-2')?.isHost).toBe(true);

    const texts = Array.from(room.state.messages).map((m) => m.text);
    expect(texts).toContain('Alden left the lobby.');
    expect(texts).toContain('Rowan is now the host.');
  });

  it('only allows the host to start the match and locks the room', () => {
    const { room, handlers, lock } = createRoomHarness();
    const host = makeClient('session-1');
    const guest = makeClient('session-2');

    room.onJoin(host, { playerName: 'Alden' });
    room.onJoin(guest, { playerName: 'Rowan' });

    const startHandler = handlers.get(MESSAGE_TYPES.START_MATCH);
    expect(startHandler).toBeDefined();

    startHandler?.(guest);
    expect(room.state.phase).toBe('lobby');
    expect(lock).not.toHaveBeenCalled();

    startHandler?.(host);
    expect(room.state.phase).toBe('playing');
    expect(lock).toHaveBeenCalledTimes(1);

    const texts = Array.from(room.state.messages).map((m) => m.text);
    expect(texts).toContain('Match started by Alden.');
  });

  it('moves and jumps a player on simulation ticks from PLAYER_INPUT messages', () => {
    const { room, handlers, tick } = createRoomHarness();
    const client = makeClient('session-1');
    room.onJoin(client, { playerName: 'Alden' });

    const player = room.state.players.get('session-1');
    expect(player).toBeDefined();
    const initialZ = player?.z ?? 0;

    const inputHandler = handlers.get(MESSAGE_TYPES.PLAYER_INPUT);
    expect(inputHandler).toBeDefined();

    inputHandler?.(client, {
      forward: true,
      backward: false,
      left: false,
      right: false,
      jump: true,
    });
    tick(100);

    expect(player?.z ?? 0).toBeLessThan(initialZ);
    expect(player?.y ?? 0).toBeGreaterThan(0);
    expect(player?.action).toBe('run');
  });
});
