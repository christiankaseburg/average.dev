import type { Client } from 'colyseus';
import {
  CLIENT_COMMANDS,
  COMBAT_WEAPON_PROFILES,
  DEFAULT_GAME_MAP_ID,
  DEFAULT_GAME_MODE,
  MAP_GAME_LIMITS,
  PLAYER_COLLISION_RADIUS,
  PLAYER_MOVEMENT_CONFIG,
  SERVER_EVENTS,
  getMapDefinition,
  getMapMovementHalfBound,
} from '@average.dev/palisade-shared';
import { describe, expect, it, vi } from 'vitest';
import { GameRoom } from './GameRoom';
import { StructureSchema } from './schema/GameState';

type MessageHandler = (client: Client, message: unknown) => void;

type MockClient = Client & {
  send: ReturnType<typeof vi.fn>;
  leave: ReturnType<typeof vi.fn>;
};

function createMockClient(sessionId: string): MockClient {
  return {
    sessionId,
    send: vi.fn(),
    leave: vi.fn().mockResolvedValue(undefined),
  } as unknown as MockClient;
}

function createTestableRoom(): {
  room: GameRoom;
  clients: MockClient[];
  disconnectSpy: ReturnType<typeof vi.fn>;
  setMetadataSpy: ReturnType<typeof vi.fn>;
  broadcastSpy: ReturnType<typeof vi.fn>;
  sendMessage: (type: string, client: Client, payload: unknown) => void;
  tick: (deltaMs: number) => void;
  joinClient: (client: MockClient, options?: { playerName?: string }) => void;
  readyAndStart: (
    host: MockClient,
    players: Array<{ client: MockClient; buildType?: 'regular' | 'mage' }>
  ) => void;
} {
  const room = new GameRoom();
  const clients: MockClient[] = [];
  const disconnectSpy = vi.fn().mockResolvedValue(undefined);
  const setMetadataSpy = vi.fn().mockResolvedValue(undefined);
  const broadcastSpy = vi.fn();
  const messageHandlers = new Map<string, MessageHandler>();
  let simulationCallback: ((deltaMs: number) => void) | null = null;

  (room as unknown as { clients: MockClient[] }).clients = clients;
  room.setMetadata = setMetadataSpy;
  room.disconnect = disconnectSpy;
  room.broadcast = broadcastSpy as GameRoom['broadcast'];
  room.setPatchRate = vi.fn();
  room.onMessage = vi.fn((type: string | number, handler: MessageHandler) => {
    messageHandlers.set(String(type), handler);
    return () => {
      messageHandlers.delete(String(type));
    };
  }) as GameRoom['onMessage'];
  room.setSimulationInterval = vi.fn((callback: (deltaMs: number) => void) => {
    simulationCallback = callback;
  }) as GameRoom['setSimulationInterval'];

  const sendMessage = (type: string, client: Client, payload: unknown) => {
    messageHandlers.get(type)?.(client, payload);
  };

  return {
    room,
    clients,
    disconnectSpy,
    setMetadataSpy,
    broadcastSpy,
    sendMessage,
    tick: (deltaMs: number) => {
      simulationCallback?.(deltaMs);
    },
    joinClient: (client: MockClient, options = {}) => {
      clients.push(client);
      room.onJoin(client, options);
    },
    readyAndStart: (host, players) => {
      for (const entry of players) {
        sendMessage(CLIENT_COMMANDS.LOBBY_READY, entry.client, {
          buildType: entry.buildType ?? 'regular',
          ready: true,
        });
      }
      sendMessage(CLIENT_COMMANDS.LOBBY_START, host, {});
    },
  };
}

describe('GameRoom', () => {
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

  it('moves players on simulation ticks from sanitized cmd:player:input messages', () => {
    const { room, sendMessage, tick, readyAndStart } = createTestableRoom();
    room.onCreate({ gameName: 'Move Keep', gameMode: 'sandbox' });

    const alice = createMockClient('sess-1');
    const bob = createMockClient('sess-2');
    room.onJoin(alice, { playerName: 'Alice' });
    room.onJoin(bob, { playerName: 'Bob' });
    readyAndStart(alice, [{ client: alice }, { client: bob }]);

    const bobInitialX = room.state.players.get('sess-2')!.x;
    const bobInitialZ = room.state.players.get('sess-2')!.z;

    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, alice, {
      forward: true,
      backward: false,
      left: false,
      right: false,
      cameraYaw: 0,
      seq: 3,
    });

    tick(100);

    const aliceState = room.state.players.get('sess-1')!;
    const bobState = room.state.players.get('sess-2')!;
    expect(aliceState.z).toBeCloseTo(-PLAYER_MOVEMENT_CONFIG.moveSpeed * 0.1, 4);
    expect(aliceState.vx).toBeCloseTo(0, 4);
    expect(aliceState.vz).toBeCloseTo(-PLAYER_MOVEMENT_CONFIG.moveSpeed, 4);
    expect(aliceState.action).toBe('move');
    expect(aliceState.rotationY).toBeCloseTo(Math.PI, 4);
    expect(aliceState.lastInputSeq).toBe(3);

    // Bob should remain stationary with no input
    expect(bobState.x).toBe(bobInitialX);
    expect(bobState.z).toBe(bobInitialZ);
    expect(bobState.action).toBe('idle');

    // Releasing keys returns Alice to idle while keeping her facing
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, alice, {
      forward: false,
      backward: false,
      left: false,
      right: false,
      cameraYaw: 0,
      seq: 4,
    });
    tick(50);

    expect(aliceState.vx).toBe(0);
    expect(aliceState.vz).toBe(0);
    expect(aliceState.action).toBe('idle');
    expect(aliceState.rotationY).toBeCloseTo(Math.PI, 4);
    expect(aliceState.lastInputSeq).toBe(4);
  });

  it('isolates multiple players, clamps to map bounds, and ignores unknown clients', async () => {
    const { room, sendMessage, tick, readyAndStart } = createTestableRoom();
    room.onCreate({ mapId: 'uv_playground' });

    const alice = createMockClient('sess-1');
    const bob = createMockClient('sess-2');
    const ghost = createMockClient('ghost');
    room.onJoin(alice, { playerName: 'Alice' });
    room.onJoin(bob, { playerName: 'Bob' });
    readyAndStart(alice, [{ client: alice }, { client: bob }]);

    const bobInitialZ = room.state.players.get('sess-2')!.z;

    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, ghost, {
      forward: true,
      cameraYaw: 0,
      seq: 99,
    });
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, alice, {
      right: true,
      cameraYaw: 0,
      seq: 1,
    });
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, bob, {
      backward: true,
      cameraYaw: 0,
      seq: 2,
    });

    for (let i = 0; i < 40; i += 1) {
      tick(100);
    }

    const halfBound = getMapMovementHalfBound();
    expect(room.state.players.get('sess-1')!.x).toBe(halfBound);
    expect(room.state.players.get('sess-2')!.z).toBeGreaterThan(bobInitialZ);

    await room.onLeave(alice);
    // Sending after leave should be ignored cleanly
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, alice, {
      left: true,
      cameraYaw: 0,
      seq: 5,
    });
    tick(100);
    expect(room.state.players.has('sess-1')).toBe(false);
    expect(room.state.players.has('sess-2')).toBe(true);
  });

  it('steps multiple queued inputs sequentially within a single simulation tick', () => {
    const { room, sendMessage, tick, readyAndStart } = createTestableRoom();
    room.onCreate({ gameName: 'Queue Keep', gameMode: 'sandbox' });

    const alice = createMockClient('sess-1');
    room.onJoin(alice, { playerName: 'Alice' });
    readyAndStart(alice, [{ client: alice }]);

    // Queue moving right then forward within one 100ms tick (50ms each)
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, alice, {
      forward: false,
      backward: false,
      left: false,
      right: true,
      cameraYaw: 0,
      seq: 1,
    });
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, alice, {
      forward: true,
      backward: false,
      left: false,
      right: false,
      cameraYaw: 0,
      seq: 2,
    });

    tick(100);

    const aliceState = room.state.players.get('sess-1')!;
    expect(aliceState.x).toBeCloseTo(PLAYER_MOVEMENT_CONFIG.moveSpeed * 0.05, 4);
    expect(aliceState.z).toBeCloseTo(-PLAYER_MOVEMENT_CONFIG.moveSpeed * 0.05, 4);
    expect(aliceState.lastInputSeq).toBe(2);
    expect(aliceState.rotationY).toBeCloseTo(Math.PI, 4);
  });

  it('replicates aimRotationY facing while strafing or standing idle in OTS mode', () => {
    const { room, sendMessage, tick, readyAndStart } = createTestableRoom();
    room.onCreate({ gameName: 'OTS Keep', gameMode: 'sandbox' });

    const alice = createMockClient('sess-1');
    room.onJoin(alice, { playerName: 'Alice' });
    readyAndStart(alice, [{ client: alice }]);

    // Strafe right relative to cameraYaw=0 while aiming downrange (PI)
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, alice, {
      forward: false,
      backward: false,
      left: false,
      right: true,
      cameraYaw: 0,
      aimRotationY: Math.PI,
      seq: 1,
    });
    tick(100);

    const aliceState = room.state.players.get('sess-1')!;
    expect(aliceState.x).toBeCloseTo(PLAYER_MOVEMENT_CONFIG.moveSpeed * 0.1, 4);
    expect(aliceState.z).toBeCloseTo(0, 4);
    expect(aliceState.rotationY).toBeCloseTo(Math.PI, 4);
    expect(aliceState.action).toBe('move');

    // Rotate aim while standing idle
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, alice, {
      forward: false,
      backward: false,
      left: false,
      right: false,
      cameraYaw: -Math.PI / 2,
      aimRotationY: Math.PI / 2,
      seq: 2,
    });
    tick(50);

    expect(aliceState.action).toBe('idle');
    expect(aliceState.vx).toBe(0);
    expect(aliceState.vz).toBe(0);
    expect(aliceState.rotationY).toBeCloseTo(Math.PI / 2, 4);
  });

  it('snaps and syncs valid core structure batches while rejecting overlaps, unknown, and sandbox ids', () => {
    const { room, sendMessage } = createTestableRoom();
    room.onCreate({ gameName: 'Builder Keep' });

    const alice = createMockClient('sess-1');
    const bob = createMockClient('sess-2');
    const ghost = createMockClient('ghost');
    room.onJoin(alice, { playerName: 'Alice' });
    room.onJoin(bob, { playerName: 'Bob' });

    // Unknown clients cannot place structures
    sendMessage(CLIENT_COMMANDS.BUILD_PLACE, ghost, {
      placements: [{ structureId: 'wall', x: 0.2, z: 0.2, rotationY: 0 }],
    });
    expect(room.state.structures.size).toBe(0);

    // Valid batch with an overlapping duplicate inside the same batch and an unknown id
    sendMessage(CLIENT_COMMANDS.BUILD_PLACE, alice, {
      placements: [
        { structureId: 'wall', x: 0.1, z: 0.2, rotationY: 0.05 },
        { structureId: 'wall', x: 0.4, z: 0.4, rotationY: 0 },
        { structureId: 'wood_wall', x: 1.1, z: 0.2, rotationY: Math.PI / 2 },
        { structureId: 'unknown_obj', x: 3.5, z: 3.5, rotationY: 0 },
      ],
    });

    expect(room.state.structures.size).toBe(2);
    const first = room.state.structures.get('struct_1')!;
    const second = room.state.structures.get('struct_2')!;

    expect(first.structureId).toBe('wall');
    expect(first.x).toBe(0.5);
    expect(first.z).toBe(0.5);
    expect(first.rotationY).toBeCloseTo(0, 4);
    expect(first.ownerSessionId).toBe('sess-1');

    expect(second.structureId).toBe('wood_wall');
    expect(second.x).toBe(1.5);
    expect(second.z).toBe(0.5);
    expect(second.rotationY).toBeCloseTo(Math.PI / 2, 4);

    // Core wood_tower structure is accepted in multiplayer rooms
    sendMessage(CLIENT_COMMANDS.BUILD_PLACE, alice, {
      placements: [{ structureId: 'wood_tower', x: 6.5, z: 2.5, rotationY: 0 }],
    });
    expect(room.state.structures.size).toBe(3);
    expect(room.state.structures.get('struct_3')?.structureId).toBe('wood_tower');

    // Removed structures are rejected as unknown_structure
    for (const removedId of ['pillar', 'watchtower_2x2', 'gate_2x1']) {
      sendMessage(CLIENT_COMMANDS.BUILD_PLACE, alice, {
        placements: [{ structureId: removedId, x: 6, z: 6, rotationY: 0 }],
      });
      expect(room.state.structures.size).toBe(3);
      expect(alice.send).toHaveBeenLastCalledWith(
        SERVER_EVENTS.BUILD_REJECTED,
        expect.objectContaining({
          reason: 'unknown_structure',
          structureId: removedId,
        })
      );
    }

    // Subsequent overlapping placement against existing structure is rejected with event
    sendMessage(CLIENT_COMMANDS.BUILD_PLACE, alice, {
      placements: [{ structureId: 'wood_wall', x: 0.5, z: 0.5, rotationY: 0 }],
    });
    expect(room.state.structures.size).toBe(3);
    expect(alice.send).toHaveBeenLastCalledWith(
      SERVER_EVENTS.BUILD_REJECTED,
      expect.objectContaining({
        reason: 'overlap',
        structureId: 'wood_wall',
      })
    );

    // Unknown clients cannot remove structures
    sendMessage(CLIENT_COMMANDS.BUILD_REMOVE, ghost, { structureId: 'struct_1' });
    expect(room.state.structures.size).toBe(3);

    // Non-creator players cannot remove another player's structure
    sendMessage(CLIENT_COMMANDS.BUILD_REMOVE, bob, { structureId: 'struct_1' });
    expect(room.state.structures.size).toBe(3);
    expect(bob.send).toHaveBeenLastCalledWith(
      SERVER_EVENTS.BUILD_REJECTED,
      expect.objectContaining({
        reason: 'not_owner',
        structureId: 'struct_1',
      })
    );

    // Removing a missing structure emits not_found
    sendMessage(CLIENT_COMMANDS.BUILD_REMOVE, alice, { structureId: 'struct_missing' });
    expect(alice.send).toHaveBeenLastCalledWith(
      SERVER_EVENTS.BUILD_REJECTED,
      expect.objectContaining({
        reason: 'not_found',
        structureId: 'struct_missing',
      })
    );

    // Creator can remove their own structure
    sendMessage(CLIENT_COMMANDS.BUILD_REMOVE, alice, { structureId: 'struct_1' });
    expect(room.state.structures.size).toBe(2);
    expect(room.state.structures.has('struct_1')).toBe(false);
    expect(room.state.structures.has('struct_2')).toBe(true);
  });

  it('broadcasts join/leave system entries and sanitized player chat messages', async () => {
    const { room, broadcastSpy, sendMessage } = createTestableRoom();
    room.onCreate({ gameName: 'Chat Keep' });

    const alice = createMockClient('sess-1');
    const bob = createMockClient('sess-2');
    const ghost = createMockClient('ghost');

    room.onJoin(alice, { playerName: 'Alice' });
    expect(broadcastSpy).toHaveBeenLastCalledWith(
      SERVER_EVENTS.CHAT_MESSAGE,
      expect.objectContaining({
        kind: 'system',
        text: 'Alice joined the realm.',
      })
    );

    room.onJoin(bob, { playerName: 'Bob' });
    broadcastSpy.mockClear();

    // Unknown clients and blank messages are ignored
    sendMessage(CLIENT_COMMANDS.CHAT_SEND, ghost, { text: 'Intruder!' });
    sendMessage(CLIENT_COMMANDS.CHAT_SEND, alice, { text: '   ' });
    expect(broadcastSpy).not.toHaveBeenCalled();

    // Valid player message broadcasts with sender metadata
    sendMessage(CLIENT_COMMANDS.CHAT_SEND, alice, { text: '  Need   wood!  ' });
    expect(broadcastSpy).toHaveBeenLastCalledWith(
      SERVER_EVENTS.CHAT_MESSAGE,
      expect.objectContaining({
        kind: 'player',
        senderName: 'Alice',
        senderSessionId: 'sess-1',
        text: 'Need wood!',
      })
    );

    await room.onLeave(alice);
    expect(broadcastSpy).toHaveBeenLastCalledWith(
      SERVER_EVENTS.CHAT_MESSAGE,
      expect.objectContaining({
        kind: 'system',
        text: 'Alice left the realm.',
      })
    );
  });

  it('broadcasts validated player attacks with weaponStyle and applies server-authoritative slowdown', () => {
    const { room, broadcastSpy, sendMessage, tick, readyAndStart } = createTestableRoom();
    room.onCreate({ gameName: 'Combat Keep' });

    const alice = createMockClient('sess-1');
    const ghost = createMockClient('ghost');
    room.onJoin(alice, { playerName: 'Alice' });
    readyAndStart(alice, [{ client: alice }]);
    broadcastSpy.mockClear();

    sendMessage(CLIENT_COMMANDS.PLAYER_ATTACK, ghost, { comboStep: 1 });
    expect(broadcastSpy).not.toHaveBeenCalled();

    // Switch weapon to sword and ignore invalid weapon id
    sendMessage(CLIENT_COMMANDS.PLAYER_WEAPON, alice, { weaponId: 'weapon_laser' });
    expect(room.state.players.get('sess-1')!.weaponStyle).toBe('unarmed');
    sendMessage(CLIENT_COMMANDS.PLAYER_WEAPON, alice, { weaponId: 'weapon_sword_iron' });
    expect(room.state.players.get('sess-1')!.weaponStyle).toBe('sword');

    sendMessage(CLIENT_COMMANDS.PLAYER_ATTACK, alice, { comboStep: 1 });
    expect(broadcastSpy).toHaveBeenLastCalledWith(
      SERVER_EVENTS.PLAYER_ATTACK,
      expect.objectContaining({
        sessionId: 'sess-1',
        comboStep: 1,
        weaponStyle: 'sword',
      })
    );

    // Moving while swinging sword slows velocity to step 1 multiplier
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, alice, {
      forward: false,
      backward: false,
      left: false,
      right: true,
      cameraYaw: 0,
      seq: 1,
    });
    tick(100);
    const aliceState = room.state.players.get('sess-1')!;
    const expectedMult = COMBAT_WEAPON_PROFILES.sword.steps[0].moveSpeedMultiplier;
    expect(aliceState.vx).toBeCloseTo(PLAYER_MOVEMENT_CONFIG.moveSpeed * expectedMult, 4);

    // After recovery elapses, speed returns to 1.0x
    for (let i = 0; i < 10; i += 1) {
      tick(100);
    }
    expect(aliceState.vx).toBeCloseTo(PLAYER_MOVEMENT_CONFIG.moveSpeed, 4);
  });

  it('rejects spam-clicked attacks faster than animation cadence', () => {
    vi.useFakeTimers();
    try {
      const { room, joinClient, sendMessage, tick, readyAndStart, broadcastSpy } =
        createTestableRoom();
      room.onCreate({ gameName: 'Cadence Keep' });

      const alice = createMockClient('sess-1');
      joinClient(alice, { playerName: 'Alice' });
      readyAndStart(alice, [{ client: alice, buildType: 'regular' }]);

      // Bow: spam 6 attacks quickly -> only 1 accepted until animation finishes
      sendMessage(CLIENT_COMMANDS.PLAYER_WEAPON, alice, { weaponId: 'weapon_bow_wood' });
      broadcastSpy.mockClear();
      for (let i = 0; i < 6; i += 1) {
        sendMessage(CLIENT_COMMANDS.PLAYER_ATTACK, alice, { weaponStyle: 'bow', aimYaw: 0 });
        vi.advanceTimersByTime(50);
        tick(50);
      }
      const bowEvents = broadcastSpy.mock.calls.filter(
        (call) => call[0] === SERVER_EVENTS.PLAYER_ATTACK
      );
      expect(bowEvents).toHaveLength(1);

      // Wait for bow clip to finish -> next shot accepted
      for (let i = 0; i < 12; i += 1) {
        vi.advanceTimersByTime(50);
        tick(50);
      }
      sendMessage(CLIENT_COMMANDS.PLAYER_ATTACK, alice, { weaponStyle: 'bow', aimYaw: 0 });
      const bowEventsAfter = broadcastSpy.mock.calls.filter(
        (call) => call[0] === SERVER_EVENTS.PLAYER_ATTACK
      );
      expect(bowEventsAfter).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('broadcasts buffered flag and loops 1 -> 2 -> 1 -> 2 on held sword attack packets', () => {
    vi.useFakeTimers();
    try {
      const { room, joinClient, sendMessage, tick, readyAndStart, broadcastSpy } =
        createTestableRoom();
      room.onCreate({ gameName: 'Hold Combo Keep' });

      const alice = createMockClient('sess-1');
      joinClient(alice, { playerName: 'Alice' });
      readyAndStart(alice, [{ client: alice, buildType: 'regular' }]);
      sendMessage(CLIENT_COMMANDS.PLAYER_WEAPON, alice, { weaponId: 'weapon_sword_iron' });
      broadcastSpy.mockClear();

      for (let i = 0; i < 65; i += 1) {
        sendMessage(CLIENT_COMMANDS.PLAYER_ATTACK, alice, {
          weaponStyle: 'sword',
          aimYaw: 0,
        });
        vi.advanceTimersByTime(50);
        tick(50);
      }

      const swordEvents = broadcastSpy.mock.calls
        .filter((call) => call[0] === SERVER_EVENTS.PLAYER_ATTACK)
        .map((call) => call[1] as { comboStep: 1 | 2; buffered?: boolean });

      expect(swordEvents.length).toBeGreaterThanOrEqual(4);
      expect(swordEvents.slice(0, 4).map((e) => e.comboStep)).toEqual([1, 2, 1, 2]);
      expect(swordEvents[1].buffered).toBe(true);
      expect(swordEvents[3].buffered).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('enforces lobby ready gate, leader transfer, kick, and ping connectivity levels', () => {
    const { room, joinClient, sendMessage, broadcastSpy } = createTestableRoom();
    room.onCreate({ gameName: 'Lobby Keep' });

    const alice = createMockClient('sess-1');
    const bob = createMockClient('sess-2');
    joinClient(alice, { playerName: 'Alice' });
    joinClient(bob, { playerName: 'Bob' });

    expect(room.state.phase).toBe('lobby');
    expect(alice.send).toHaveBeenCalledWith(SERVER_EVENTS.PLAYER_PING, { seq: 1 });

    // Pong updates ping (connectionQuality is derived client-side from pingMs)
    sendMessage(CLIENT_COMMANDS.PLAYER_PONG, alice, { seq: 1 });
    expect(room.state.players.get('sess-1')?.pingMs).toBeGreaterThanOrEqual(0);

    // Cannot start before everyone is ready
    sendMessage(CLIENT_COMMANDS.LOBBY_READY, alice, { buildType: 'regular', ready: true });
    sendMessage(CLIENT_COMMANDS.LOBBY_START, alice, {});
    expect(room.state.phase).toBe('lobby');

    // Non-host cannot kick or transfer leader
    sendMessage(CLIENT_COMMANDS.LOBBY_KICK, bob, { targetSessionId: 'sess-1' });
    expect(alice.leave).not.toHaveBeenCalled();

    // Leader transfers party leader to Bob
    sendMessage(CLIENT_COMMANDS.LOBBY_TRANSFER_LEADER, alice, { targetSessionId: 'sess-2' });
    expect(room.state.hostSessionId).toBe('sess-2');

    // New leader kicks Alice
    sendMessage(CLIENT_COMMANDS.LOBBY_KICK, bob, { targetSessionId: 'sess-1' });
    expect(alice.send).toHaveBeenCalledWith(
      SERVER_EVENTS.LOBBY_KICKED,
      expect.objectContaining({ kickedByName: 'Bob' })
    );
    expect(alice.leave).toHaveBeenCalledWith(4001, 'Kicked by party leader');

    // Bob selects Mage, marks Ready, and starts solo
    room.state.players.delete('sess-1');
    sendMessage(CLIENT_COMMANDS.LOBBY_READY, bob, { buildType: 'mage', ready: true });
    expect(room.state.players.get('sess-2')?.weaponStyle).toBe('mage_hand');
    expect(room.state.players.get('sess-2')?.weaponId).toBe('weapon_mage_hands');

    // Mage cannot switch to sword
    sendMessage(CLIENT_COMMANDS.PLAYER_WEAPON, bob, { weaponId: 'weapon_sword_iron' });
    expect(room.state.players.get('sess-2')?.weaponId).toBe('weapon_mage_hands');
    expect(room.state.players.get('sess-2')?.weaponStyle).toBe('mage_hand');

    broadcastSpy.mockClear();
    sendMessage(CLIENT_COMMANDS.LOBBY_START, bob, {});
    expect(room.state.phase).toBe('playing');
  });

  it('resolves mage orb hits, eliminates at 0 HP, blocks downed input, and respawns cleanly', () => {
    const { room, joinClient, sendMessage, tick, readyAndStart, broadcastSpy } =
      createTestableRoom();
    room.onCreate({ gameName: 'Arena Keep', gameMode: 'sandbox' });

    const mage = createMockClient('mage-1');
    const target = createMockClient('reg-1');
    joinClient(mage, { playerName: 'Merlin' });
    joinClient(target, { playerName: 'Knight' });
    readyAndStart(mage, [
      { client: mage, buildType: 'mage' },
      { client: target, buildType: 'regular' },
    ]);

    const mageState = room.state.players.get('mage-1')!;
    const targetState = room.state.players.get('reg-1')!;
    mageState.x = 0;
    mageState.z = 0;
    targetState.x = 0;
    targetState.z = 3;
    targetState.hp = 18;

    sendMessage(CLIENT_COMMANDS.PLAYER_ATTACK, mage, {
      weaponId: 'weapon_mage_hands',
      weaponStyle: 'mage_hand',
      comboStep: 1,
      aimYaw: 0,
      aimPitch: 0,
    });

    // Advance past release delay (~290ms) + projectile flight (~150ms)
    for (let i = 0; i < 12; i += 1) {
      tick(50);
    }

    expect(targetState.hp).toBe(0);
    expect(targetState.alive).toBe(false);
    expect(targetState.action).toBe('downed');
    expect(broadcastSpy).toHaveBeenCalledWith(
      SERVER_EVENTS.COMBAT_ELIMINATED,
      expect.objectContaining({ targetId: 'reg-1', attackerId: 'mage-1' })
    );

    // Downed player cannot move
    const downedX = targetState.x;
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, target, {
      right: true,
      cameraYaw: 0,
      seq: 10,
    });
    tick(100);
    expect(targetState.x).toBe(downedX);

    // Manual Respawn restores 100 HP and alive state
    sendMessage(CLIENT_COMMANDS.PLAYER_RESPAWN, target, {});
    expect(targetState.hp).toBe(100);
    expect(targetState.alive).toBe(true);
    expect(targetState.action).toBe('idle');

    // Late joiner must pick build before spawning alive
    const late = createMockClient('late-1');
    joinClient(late, { playerName: 'Late' });
    expect(room.state.players.get('late-1')?.alive).toBe(false);
    expect(room.state.players.get('late-1')?.hasChosenBuild).toBe(false);
    sendMessage(CLIENT_COMMANDS.LOBBY_READY, late, { buildType: 'regular', ready: true });
    expect(room.state.players.get('late-1')?.alive).toBe(true);
    expect(room.state.players.get('late-1')?.hp).toBe(100);
  });

  it('tracks live cursor aimYaw while moving during windup and fires at the release-time aim', () => {
    const { room, joinClient, sendMessage, tick, readyAndStart } = createTestableRoom();
    room.onCreate({ gameName: 'LiveAim Keep' });

    const alice = createMockClient('alice-1');
    joinClient(alice, { playerName: 'Alice' });
    readyAndStart(alice, [{ client: alice, buildType: 'regular' }]);
    sendMessage(CLIENT_COMMANDS.PLAYER_WEAPON, alice, { weaponId: 'weapon_bow_wood' });

    // Start bow draw aimed north (0 rad)
    sendMessage(CLIENT_COMMANDS.PLAYER_ATTACK, alice, {
      weaponStyle: 'bow',
      aimYaw: 0,
      aimPitch: 0,
    });
    // Strafe right while sweeping cursor east (+PI/2) before arrow releases
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, alice, {
      right: true,
      cameraYaw: 0,
      aimYaw: Math.PI / 2,
      aimPitch: 0,
      seq: 1,
    });

    // Advance into draw window -> player keeps facing live aimYaw (+PI/2) even while moving
    tick(100);
    const aliceState = room.state.players.get('alice-1')!;
    expect(aliceState.rotationY).toBeCloseTo(Math.PI / 2, 3);

    // Advance past bow release (~435ms at 1.15x) -> spawned arrow travels east (+X)!
    for (let i = 0; i < 8; i += 1) {
      tick(50);
    }
    expect(room.state.projectiles.size).toBe(1);
    const arrow = Array.from(room.state.projectiles.values())[0];
    expect(arrow.vx).toBeGreaterThan(20);
    expect(Math.abs(arrow.vz)).toBeLessThan(2);
  });

  it('enforces structure and alive player collisions, allows walking over downed players, pushes idle players out of built walls, and blocks wall-hugging shots', () => {
    const { room, joinClient, sendMessage, tick, readyAndStart } = createTestableRoom();
    room.onCreate({ gameName: 'Collision Keep', gameMode: 'sandbox' });

    const alice = createMockClient('alice-1');
    const bob = createMockClient('bob-1');
    joinClient(alice, { playerName: 'Alice' });
    joinClient(bob, { playerName: 'Bob' });
    readyAndStart(alice, [
      { client: alice, buildType: 'regular' },
      { client: bob, buildType: 'regular' },
    ]);

    const aliceState = room.state.players.get('alice-1');
    const bobState = room.state.players.get('bob-1');
    expect(aliceState).toBeDefined();
    expect(bobState).toBeDefined();
    if (!aliceState || !bobState) {
      return;
    }

    // Build a wood_wall at (0.5, 1.5) -> north face at z = 1.33
    sendMessage(CLIENT_COMMANDS.BUILD_PLACE, alice, {
      placements: [{ structureId: 'wood_wall', x: 0.5, z: 1.5, rotationY: 0 }],
    });
    aliceState.x = 0.5;
    aliceState.z = 0.0;
    bobState.x = 5.0;
    bobState.z = 5.0;

    // Move Alice south (+Z) into the wall -> stops cleanly at 1.33 - 0.38 = 0.95
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, alice, {
      backward: true,
      cameraYaw: 0,
      seq: 1,
    });
    for (let i = 0; i < 10; i += 1) {
      tick(50);
    }
    expect(aliceState.z).toBeCloseTo(1.33 - PLAYER_COLLISION_RADIUS, 3);

    // Move diagonally (+X, +Z) -> slides smoothly east along the wall face
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, alice, {
      backward: true,
      right: true,
      cameraYaw: 0,
      seq: 2,
    });
    tick(100);
    expect(aliceState.x).toBeGreaterThan(0.5);
    expect(aliceState.z).toBeCloseTo(1.33 - PLAYER_COLLISION_RADIUS, 3);

    // Hugging the wall and firing a bow arrow south (+Z) hits the wall instead of Bob on the other side
    aliceState.x = 0.5;
    aliceState.z = 1.33 - PLAYER_COLLISION_RADIUS;
    bobState.x = 0.5;
    bobState.z = 2.6;
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, alice, {
      forward: false,
      backward: false,
      left: false,
      right: false,
      cameraYaw: 0,
      seq: 3,
    });
    sendMessage(CLIENT_COMMANDS.PLAYER_WEAPON, alice, { weaponId: 'weapon_bow_wood' });
    sendMessage(CLIENT_COMMANDS.PLAYER_ATTACK, alice, {
      weaponStyle: 'bow',
      aimYaw: 0,
      aimPitch: 0,
    });
    for (let i = 0; i < 14; i += 1) {
      tick(50);
    }
    expect(bobState.hp).toBe(100);

    // Alive Bob blocks Alice from walking through him; downed Bob lets Alice pass
    aliceState.x = 0;
    aliceState.z = -3;
    bobState.x = 1.5;
    bobState.z = -3;
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, alice, {
      right: true,
      cameraYaw: 0,
      seq: 4,
    });
    for (let i = 0; i < 8; i += 1) {
      tick(50);
    }
    expect(aliceState.x).toBeLessThanOrEqual(1.5 - PLAYER_COLLISION_RADIUS * 2 + 0.01);

    bobState.alive = false;
    bobState.action = 'downed';
    for (let i = 0; i < 8; i += 1) {
      tick(50);
    }
    expect(aliceState.x).toBeGreaterThan(2.0);

    // Placing a wall directly over an idle player gently pushes them to the nearest free edge
    aliceState.x = -3.5;
    aliceState.z = -3.4;
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, alice, {
      forward: false,
      backward: false,
      left: false,
      right: false,
      cameraYaw: 0,
      seq: 5,
    });
    sendMessage(CLIENT_COMMANDS.BUILD_PLACE, alice, {
      placements: [{ structureId: 'wood_wall', x: -3.5, z: -3.5, rotationY: 0 }],
    });
    tick(50);
    expect(aliceState.z).toBeCloseTo(-3.33 + PLAYER_COLLISION_RADIUS, 3);
  });

  it('defaults new rooms to greek_wilderness survivor mode and populates resources and metadata', () => {
    const { room, setMetadataSpy } = createTestableRoom();
    room.onCreate({ gameName: 'Wilderness Run' });

    expect(room.state.mapId).toBe(DEFAULT_GAME_MAP_ID);
    expect(room.state.gameMode).toBe(DEFAULT_GAME_MODE);
    expect(room.state.resources.size).toBe(24);
    expect(setMetadataSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        mapId: 'greek_wilderness',
        gameMode: 'survivor',
      })
    );
  });

  it('clamps to 80x80 bounds and blocks walking through map boulders on greek_wilderness', () => {
    const { room, sendMessage, tick, readyAndStart } = createTestableRoom();
    room.onCreate({ mapId: 'greek_wilderness' });

    const alice = createMockClient('sess-1');
    room.onJoin(alice, { playerName: 'Alice' });
    readyAndStart(alice, [{ client: alice }]);

    const aliceState = room.state.players.get('sess-1')!;
    const wilderness = getMapDefinition('greek_wilderness')!;
    const boulder = wilderness.resources.find((r) => r.resourceType === 'stone')!;

    aliceState.x = boulder.x - 2.2;
    aliceState.z = boulder.z;
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, alice, {
      right: true,
      cameraYaw: 0,
      seq: 1,
    });
    for (let i = 0; i < 20; i += 1) {
      tick(50);
    }
    expect(Math.hypot(aliceState.x - boulder.x, aliceState.z - boulder.z)).toBeGreaterThan(
      0.9
    );

    aliceState.x = 36;
    aliceState.z = 0;
    for (let i = 0; i < 40; i += 1) {
      tick(50);
    }
    expect(aliceState.x).toBeCloseTo(getMapMovementHalfBound(80), 1);
  });

  it('rejects building on map resources or noBuildZones and enforces maxStructuresPerRoom', () => {
    const { room, sendMessage } = createTestableRoom();
    room.onCreate({ mapId: 'greek_wilderness' });

    const alice = createMockClient('sess-1');
    room.onJoin(alice, { playerName: 'Alice' });

    const wilderness = getMapDefinition('greek_wilderness')!;
    const tree = wilderness.resources.find((r) => r.resourceType === 'wood')!;
    const nbz = wilderness.noBuildZones[0];

    sendMessage(CLIENT_COMMANDS.BUILD_PLACE, alice, {
      placements: [{ structureId: 'wood_wall', x: tree.x, z: tree.z, rotationY: 0 }],
    });
    expect(alice.send).toHaveBeenCalledWith(
      SERVER_EVENTS.BUILD_REJECTED,
      expect.objectContaining({ reason: 'blocked_by_map' })
    );

    alice.send.mockClear();
    sendMessage(CLIENT_COMMANDS.BUILD_PLACE, alice, {
      placements: [
        {
          structureId: 'wood_wall',
          x: (nbz.minX + nbz.maxX) / 2,
          z: (nbz.minZ + nbz.maxZ) / 2,
          rotationY: 0,
        },
      ],
    });
    expect(alice.send).toHaveBeenCalledWith(
      SERVER_EVENTS.BUILD_REJECTED,
      expect.objectContaining({ reason: 'blocked_by_map' })
    );

    // Fill state.structures to maxStructuresPerRoom and verify next build is rejected
    const sample = room.state.structures;
    for (let i = 0; i < MAP_GAME_LIMITS.maxStructuresPerRoom; i += 1) {
      const s = new StructureSchema();
      s.id = `filled_${i}`;
      s.structureId = 'wall';
      s.x = -30 + (i % 10);
      s.y = 0;
      s.z = -30 + Math.floor(i / 10);
      s.rotationY = 0;
      s.ownerSessionId = 'sess-1';
      s.createdAt = 0;
      sample.set(s.id, s);
    }
    alice.send.mockClear();
    sendMessage(CLIENT_COMMANDS.BUILD_PLACE, alice, {
      placements: [{ structureId: 'wood_wall', x: 1.5, z: 1.5, rotationY: 0 }],
    });
    expect(alice.send).toHaveBeenCalledWith(
      SERVER_EVENTS.BUILD_REJECTED,
      expect.objectContaining({ reason: 'structure_limit' })
    );
  });

  it('allows only the party leader to update map and mode settings during lobby phase', () => {
    const { room, sendMessage, joinClient, setMetadataSpy } = createTestableRoom();
    room.onCreate({ gameName: 'Test Keep', mapId: 'greek_wilderness', gameMode: 'survivor' });
    const host = createMockClient('host-1');
    const guest = createMockClient('guest-2');
    joinClient(host, { playerName: 'Host' });
    joinClient(guest, { playerName: 'Guest' });

    // Non-leader attempt is ignored
    sendMessage(CLIENT_COMMANDS.LOBBY_UPDATE_SETTINGS, guest, {
      mapId: 'uv_playground',
      gameMode: 'sandbox',
    });
    expect(room.state.mapId).toBe('greek_wilderness');
    expect(room.state.gameMode).toBe('survivor');

    // Leader switches to uv_playground requesting unsupported survivor mode -> clamped to sandbox
    setMetadataSpy.mockClear();
    sendMessage(CLIENT_COMMANDS.LOBBY_UPDATE_SETTINGS, host, {
      mapId: 'uv_playground',
      gameMode: 'survivor',
      gameName: 'Sandbox Lab',
    });
    expect(room.state.mapId).toBe('uv_playground');
    expect(room.state.gameMode).toBe('sandbox');
    expect(room.state.gameName).toBe('Sandbox Lab');
    expect(setMetadataSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        mapId: 'uv_playground',
        gameMode: 'sandbox',
        gameName: 'Sandbox Lab',
      })
    );

    // Leader switches back to greek_wilderness with survivor mode
    sendMessage(CLIENT_COMMANDS.LOBBY_UPDATE_SETTINGS, host, {
      mapId: 'greek_wilderness',
      gameMode: 'survivor',
    });
    expect(room.state.mapId).toBe('greek_wilderness');
    expect(room.state.gameMode).toBe('survivor');
    expect(room.state.resources.size).toBe(24);

    // Switching from greek_wilderness to a Duel Arena clears ALL trees/rocks and resource colliders
    sendMessage(CLIENT_COMMANDS.LOBBY_UPDATE_SETTINGS, host, {
      mapId: 'duel_arena_sky_ruins',
      gameMode: 'duel',
    });
    expect(room.state.mapId).toBe('duel_arena_sky_ruins');
    expect(room.state.gameMode).toBe('duel');
    expect(room.state.resources.size).toBe(0);
    const duelCol = room.getModeContext().getMapCollision();
    expect(duelCol.movementCircles.every((c) => !c.id.includes('tree') && !c.id.includes('rock'))).toBe(
      true
    );
  });

  it('allows only the party leader to disband the lobby and disconnects all clients', () => {
    const { room, sendMessage, joinClient, broadcastSpy, disconnectSpy } = createTestableRoom();
    room.onCreate({ gameName: 'Test Keep' });
    const host = createMockClient('host-1');
    const guest = createMockClient('guest-2');
    joinClient(host, { playerName: 'Leader' });
    joinClient(guest, { playerName: 'Ally' });

    sendMessage(CLIENT_COMMANDS.LOBBY_DISBAND, guest, {});
    expect(disconnectSpy).not.toHaveBeenCalled();

    sendMessage(CLIENT_COMMANDS.LOBBY_DISBAND, host, {});
    expect(broadcastSpy).toHaveBeenCalledWith(SERVER_EVENTS.LOBBY_DISBANDED, {
      disbandedByName: 'Leader',
    });
    expect(host.leave).toHaveBeenCalledWith(4002, 'Party disbanded by leader');
    expect(guest.leave).toHaveBeenCalledWith(4002, 'Party disbanded by leader');
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
  });

  it('allows only the party leader to end an active match and returns all players to lobby', () => {
    const { room, sendMessage, joinClient, tick } = createTestableRoom();
    room.onCreate({
      gameName: 'Wave Keep',
      mapId: 'greek_wilderness',
      gameMode: 'survivor',
    });
    const host = createMockClient('host-1');
    const guest = createMockClient('guest-2');
    joinClient(host, { playerName: 'Leader' });
    joinClient(guest, { playerName: 'Ally' });

    sendMessage(CLIENT_COMMANDS.LOBBY_READY, host, { buildType: 'regular', ready: true });
    sendMessage(CLIENT_COMMANDS.LOBBY_READY, guest, { buildType: 'mage', ready: true });
    sendMessage(CLIENT_COMMANDS.LOBBY_START, host, {});
    expect(room.state.phase).toBe('playing');
    expect(room.state.survivor.wavePhase).toBe('prep');
    expect(room.state.structures.size).toBeGreaterThan(0);

    // Non-host cannot end the match
    sendMessage(CLIENT_COMMANDS.LOBBY_END_GAME, guest, {});
    expect(room.state.phase).toBe('playing');

    // Simulate a jump while playing
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, host, {
      forward: false,
      backward: false,
      left: false,
      right: false,
      jump: true,
      cameraYaw: 0,
      seq: 1,
    });
    tick(50);
    expect(room.state.players.get('host-1')!.y).toBeGreaterThan(0.5);

    // Land cleanly
    for (let i = 0; i < 20; i += 1) {
      tick(50);
    }
    expect(room.state.players.get('host-1')!.y).toBeCloseTo(0.5, 4);

    // Host ends the match -> returns everyone to lobby
    sendMessage(CLIENT_COMMANDS.LOBBY_END_GAME, host, {});
    expect(room.state.phase).toBe('lobby');
    expect(room.state.survivor.wavePhase).toBe('idle');
    expect(room.state.survivor.waveNumber).toBe(0);
    expect(room.state.structures.size).toBe(0);
    expect(room.state.npcs.size).toBe(0);
    expect(room.state.players.get('host-1')!.ready).toBe(false);
    expect(room.state.players.get('guest-2')!.ready).toBe(false);
    expect(room.state.players.get('host-1')!.alive).toBe(true);
    expect(room.state.players.get('guest-2')!.alive).toBe(true);
  });

  // TODO(duel-mode): Promote this capability profile into a real DuelMode once arena rules are added.
  it('authoritatively enforces mode capabilities (disables building/removal/respawn while allowing PvP)', () => {
    const { room, sendMessage, joinClient } = createTestableRoom();
    room.onCreate({
      gameName: 'Capability Test',
      mapId: 'greek_wilderness',
      gameMode: 'sandbox',
    });
    const host = createMockClient('host-1');
    const guest = createMockClient('guest-2');
    joinClient(host, { playerName: 'Fighter A' });
    joinClient(guest, { playerName: 'Fighter B' });

    sendMessage(CLIENT_COMMANDS.LOBBY_READY, host, { buildType: 'regular', ready: true });
    sendMessage(CLIENT_COMMANDS.LOBBY_READY, guest, { buildType: 'regular', ready: true });
    sendMessage(CLIENT_COMMANDS.LOBBY_START, host, {});

    // Swap mode handler to a duel-like capability profile (no building, no removal, no respawn, PvP on)
    (
      room as unknown as {
        modeHandler: {
          modeId: string;
          capabilities: {
            allowBuilding: boolean;
            allowStructureRemoval: boolean;
            allowPvp: boolean;
            allowPlayerRespawn: boolean;
            hasWaves: boolean;
            hasCenterBase: boolean;
            hasResources: boolean;
            requireClassSelection: boolean;
          };
          onRoomCreate: () => void;
          onMatchStart: () => void;
          onMatchReset: () => void;
          step: () => void;
        };
      }
    ).modeHandler = {
      modeId: 'sandbox',
      capabilities: {
        allowBuilding: false,
        allowStructureRemoval: false,
        allowPvp: true,
        allowPlayerRespawn: false,
        hasWaves: false,
        hasCenterBase: false,
        hasResources: false,
        requireClassSelection: true,
      },
      onRoomCreate: () => undefined,
      onMatchStart: () => undefined,
      onMatchReset: () => undefined,
      step: () => undefined,
    };

    host.send.mockClear();
    sendMessage(CLIENT_COMMANDS.BUILD_PLACE, host, {
      placements: [{ structureId: 'wood_wall', x: 2.5, z: 2.5, rotationY: 0 }],
    });
    expect(room.state.structures.size).toBe(0);
    expect(host.send).toHaveBeenCalledWith(
      SERVER_EVENTS.BUILD_REJECTED,
      expect.objectContaining({ reason: 'disallowed_structure' })
    );

    host.send.mockClear();
    sendMessage(CLIENT_COMMANDS.BUILD_REMOVE, host, { structureId: 'struct_1' });
    expect(host.send).toHaveBeenCalledWith(
      SERVER_EVENTS.BUILD_REJECTED,
      expect.objectContaining({ reason: 'disallowed_structure' })
    );

    const guestState = room.state.players.get('guest-2')!;
    guestState.hp = 0;
    guestState.alive = false;
    sendMessage(CLIENT_COMMANDS.PLAYER_RESPAWN, guest, {});
    expect(guestState.alive).toBe(false);
    expect(guestState.hp).toBe(0);
  });

  it('validates Mage special skill Inferno Ascension (cast lock, cooldown, AoE impact, Duel reset)', () => {
    const { room, sendMessage, joinClient, broadcastSpy, tick } = createTestableRoom();
    room.onCreate({
      gameName: 'Inferno Duel',
      mapId: 'duel_arena_sky_ruins',
      gameMode: 'duel',
    });
    const mage = createMockClient('mage-1');
    const warrior = createMockClient('war-2');
    joinClient(mage, { playerName: 'Pyro' });
    joinClient(warrior, { playerName: 'Knight' });

    sendMessage(CLIENT_COMMANDS.LOBBY_READY, mage, {
      buildType: 'mage',
      ready: true,
      build: {
        id: 'b-mage',
        name: 'Pyro',
        classType: 'mage',
        appearance: {
          skinTone: '#DCAA82',
          clothColor: '#7A634B',
          hairColor: '#3B281E',
          hairAssetKey: null,
          facialHairAssetKey: null,
        },
        gear: {
          helm: null,
          body: null,
          legs: null,
          boots: null,
          gloves: null,
          belt: null,
          cape: null,
        },
        loadoutWeaponIds: ['weapon_mage_fire'],
        specialSkillId: 'skill_inferno_ascension',
      },
    });
    sendMessage(CLIENT_COMMANDS.LOBBY_READY, warrior, {
      buildType: 'regular',
      ready: true,
    });
    sendMessage(CLIENT_COMMANDS.LOBBY_START, mage, {});

    const stepRoom = (ms: number) => {
      const steps = Math.ceil(ms / 50);
      for (let i = 0; i < steps; i += 1) {
        tick(50);
      }
    };

    const hasBroadcast = (eventName: string) =>
      broadcastSpy.mock.calls.some((call) => call[0] === eventName);

    // Wait past Duel countdown
    stepRoom(3200);
    expect(room.state.duel.duelPhase).toBe('fighting');

    const warState = room.state.players.get('war-2')!;
    const mageState = room.state.players.get('mage-1')!;
    const initialWarHp = warState.hp;

    // Non-mage cannot cast skill
    broadcastSpy.mockClear();
    sendMessage(CLIENT_COMMANDS.PLAYER_SKILL, warrior, {
      skillId: 'skill_inferno_ascension',
    });
    expect(hasBroadcast(SERVER_EVENTS.PLAYER_SKILL_CAST)).toBe(false);

    // Mage casts Inferno Ascension targeting warrior
    sendMessage(CLIENT_COMMANDS.PLAYER_SKILL, mage, {
      skillId: 'skill_inferno_ascension',
      aimYaw: Math.PI / 2,
      targetX: warState.x,
      targetZ: warState.z,
    });
    expect(hasBroadcast(SERVER_EVENTS.PLAYER_SKILL_CAST)).toBe(true);

    // Movement input is locked during cast, yet lastInputSeq advances and key-up is recorded
    const startX = mageState.x;
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, mage, {
      forward: true,
      backward: false,
      left: false,
      right: false,
      cameraYaw: 0,
      seq: 10,
    });
    stepRoom(100);
    expect(mageState.x).toBeCloseTo(startX, 3);
    expect(mageState.lastInputSeq).toBe(10);

    // Key-up during cast clears held forward input so mage does not drift after cast ends
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, mage, {
      forward: false,
      backward: false,
      left: false,
      right: false,
      cameraYaw: 0,
      seq: 11,
    });
    stepRoom(100);
    expect(mageState.lastInputSeq).toBe(11);

    // Duplicate cast while on cooldown is rejected
    broadcastSpy.mockClear();
    sendMessage(CLIENT_COMMANDS.PLAYER_SKILL, mage, {
      skillId: 'skill_inferno_ascension',
      targetX: warState.x,
      targetZ: warState.z,
    });
    expect(hasBroadcast(SERVER_EVENTS.PLAYER_SKILL_CAST)).toBe(false);

    // Advance past launch + flight -> broadcasts PLAYER_SKILL_LAUNCH and damages warrior
    stepRoom(3500);
    expect(hasBroadcast(SERVER_EVENTS.PLAYER_SKILL_LAUNCH)).toBe(true);
    expect(hasBroadcast(SERVER_EVENTS.PLAYER_SKILL_IMPACT)).toBe(true);
    expect(warState.hp).toBeLessThan(initialWarHp);

    // Resetting the round restores cooldown immediately; verify live re-aiming redirects launch
    sendMessage(CLIENT_COMMANDS.LOBBY_RESET_ROUND, mage, {});
    stepRoom(3200);
    broadcastSpy.mockClear();
    sendMessage(CLIENT_COMMANDS.PLAYER_SKILL, mage, {
      skillId: 'skill_inferno_ascension',
      aimYaw: 0,
      targetX: 0,
      targetZ: 12,
    });
    expect(hasBroadcast(SERVER_EVENTS.PLAYER_SKILL_CAST)).toBe(true);
    // Re-aim straight at warrior mid-windup via PLAYER_INPUT
    sendMessage(CLIENT_COMMANDS.PLAYER_INPUT, mage, {
      forward: false,
      backward: false,
      left: false,
      right: false,
      cameraYaw: 0,
      aimYaw: Math.PI / 2,
      aimTargetX: warState.x,
      aimTargetZ: warState.z,
      seq: 20,
    });
    stepRoom(3300);
    const launchCall = broadcastSpy.mock.calls.find(
      (call) => call[0] === SERVER_EVENTS.PLAYER_SKILL_LAUNCH
    );
    expect(launchCall).toBeDefined();
    expect(launchCall![1].targetX).toBeCloseTo(warState.x, 1);
    expect(launchCall![1].targetZ).toBeCloseTo(warState.z, 1);
  });
});
