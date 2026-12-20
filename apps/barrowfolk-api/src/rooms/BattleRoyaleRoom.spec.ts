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
  const unlock = vi.fn().mockResolvedValue(undefined);
  let simulationCallback: ((deltaTimeMs: number) => void) | null = null;

  vi.spyOn(room, 'setMetadata').mockImplementation(setMetadata);
  vi.spyOn(room, 'lock').mockImplementation(lock);
  vi.spyOn(room, 'unlock').mockImplementation(unlock);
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
    unlock,
    tick: (deltaTimeMs: number) => simulationCallback?.(deltaTimeMs),
  };
}

function makeClient(sessionId: string): Client {
  return { sessionId } as Client;
}

function readyAllAndStart(
  handlers: Map<string, MessageHandler>,
  clients: Client[],
  host: Client,
  tick?: (deltaTimeMs: number) => void
) {
  for (const client of clients) {
    handlers.get(MESSAGE_TYPES.SET_READY)?.(client, {
      assetsLoaded: true,
      isReady: true,
    });
  }
  handlers.get(MESSAGE_TYPES.START_MATCH)?.(host);
  if (tick) {
    // Advance past the 3-second countdown into active play.
    tick(1000);
    tick(1000);
    tick(1000);
  }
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

  it('requires all players to have loaded assets and be ready before host can start', () => {
    const { room, handlers, lock, tick } = createRoomHarness();
    const host = makeClient('session-1');
    const guest = makeClient('session-2');

    room.onJoin(host, { playerName: 'Alden' });
    room.onJoin(guest, { playerName: 'Rowan' });

    // Cannot ready up before assets are loaded
    handlers.get(MESSAGE_TYPES.SET_READY)?.(host, { isReady: true });
    expect(room.state.players.get('session-1')?.isReady).toBe(false);

    // Host ready, guest not ready yet -> cannot start
    handlers.get(MESSAGE_TYPES.SET_READY)?.(host, { assetsLoaded: true, isReady: true });
    handlers.get(MESSAGE_TYPES.START_MATCH)?.(host);
    expect(room.state.phase).toBe('lobby');

    // Guest readies up -> non-host still cannot start
    handlers.get(MESSAGE_TYPES.SET_READY)?.(guest, { assetsLoaded: true, isReady: true });
    handlers.get(MESSAGE_TYPES.START_MATCH)?.(guest);
    expect(room.state.phase).toBe('lobby');
    expect(lock).not.toHaveBeenCalled();

    // Host starts -> enters 3..2..1 countdown and locks room
    handlers.get(MESSAGE_TYPES.START_MATCH)?.(host);
    expect(room.state.phase).toBe('countdown');
    expect(room.state.countdownSeconds).toBe(3);
    expect(lock).toHaveBeenCalledTimes(1);

    // Movement and attacks blocked during countdown
    const startZ = room.state.players.get('session-1')?.z ?? 0;
    handlers.get(MESSAGE_TYPES.PLAYER_INPUT)?.(host, {
      forward: true,
      backward: false,
      left: false,
      right: false,
      jump: false,
    });
    tick(1000);
    expect(room.state.phase).toBe('countdown');
    expect(room.state.countdownSeconds).toBe(2);
    expect(room.state.players.get('session-1')?.z).toBe(startZ);

    tick(1000);
    expect(room.state.countdownSeconds).toBe(1);

    tick(1000);
    expect(room.state.phase).toBe('playing');
    expect(room.state.countdownSeconds).toBe(0);
  });

  it('handles chat payloads and ignores empty messages', () => {
    const { room, handlers } = createRoomHarness();
    const client = makeClient('session-1');
    room.onJoin(client, { playerName: 'Alden' });

    const chatHandler = handlers.get(MESSAGE_TYPES.CHAT);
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
  });

  it('reassigns host when the host leaves', () => {
    const { room } = createRoomHarness();
    const first = makeClient('session-1');
    const second = makeClient('session-2');

    room.onJoin(first, { playerName: 'Alden' });
    room.onJoin(second, { playerName: 'Rowan' });
    room.onLeave(first);

    expect(room.state.players.has('session-1')).toBe(false);
    expect(room.state.hostSessionId).toBe('session-2');
    expect(room.state.players.get('session-2')?.isHost).toBe(true);
  });

  it('moves players only during playing phase and picks up items into inventory', () => {
    const { room, handlers, tick } = createRoomHarness();
    const client = makeClient('session-1');
    room.onJoin(client, { playerName: 'Alden' });
    const player = room.state.players.get('session-1');
    expect(player).toBeDefined();

    // Does not move in lobby
    const startZ = player?.z ?? 0;
    handlers.get(MESSAGE_TYPES.PLAYER_INPUT)?.(client, {
      forward: true,
      backward: false,
      left: false,
      right: false,
      jump: false,
    });
    tick(100);
    expect(player?.z).toBe(startZ);

    // Ready up & start match (advance past countdown)
    readyAllAndStart(handlers, [client], client, tick);
    const matchStartZ = player?.z ?? 0;
    tick(100);
    expect(player?.z ?? 0).toBeLessThan(matchStartZ);

    // Move onto a sword pickup -> does NOT auto-pickup until PICKUP_ITEM is sent
    const swordItem = Array.from(room.state.items.values()).find(
      (i) => i.kind === 'weapon' && i.weapon === 'sword'
    );
    expect(swordItem).toBeDefined();
    if (player && swordItem) {
      player.x = swordItem.x;
      player.z = swordItem.z;
      tick(50);
      expect(player.weapon).toBe('unarmed');
      expect(player.inventory.length).toBe(0);

      // Out-of-range pickup attempt should fail safely
      const farItem = Array.from(room.state.items.values()).find(
        (i) => i.id !== swordItem.id && Math.hypot(i.x - player.x, i.z - player.z) > 4
      );
      if (farItem) {
        handlers.get(MESSAGE_TYPES.PICKUP_ITEM)?.(client, { itemId: farItem.id });
        expect(player.inventory.length).toBe(0);
      }

      // Explicit E pickup while in range adds to inventory
      handlers.get(MESSAGE_TYPES.PICKUP_ITEM)?.(client, { itemId: swordItem.id });
      expect(player.weapon).toBe('unarmed');
      expect(player.inventory.length).toBe(1);
      expect(player.inventory[0].label).toBe('Sword');
      expect(room.state.items.has(swordItem.id)).toBe(false);

      // Equip from inventory
      handlers.get(MESSAGE_TYPES.EQUIP_FROM_INVENTORY)?.(client, {
        itemId: player.inventory[0].id,
      });
      expect(player.weapon).toBe('sword');
      expect(player.inventory.length).toBe(0);

      // Drop equipped weapon onto the ground
      const itemsBeforeDrop = room.state.items.size;
      handlers.get(MESSAGE_TYPES.DROP_ITEM)?.(client, {
        source: 'equipped',
        slot: 'weapon',
      });
      expect(player.weapon).toBe('unarmed');
      expect(room.state.items.size).toBe(itemsBeforeDrop + 1);
    }
  });

  it('spawns arrow projectiles on bow draw->release and resets match cleanly', () => {
    const { room, handlers, tick, unlock } = createRoomHarness();
    const host = makeClient('session-1');
    const guest = makeClient('session-2');
    room.onJoin(host, { playerName: 'Alden' });
    room.onJoin(guest, { playerName: 'Rowan' });
    readyAllAndStart(handlers, [host, guest], host, tick);

    const p1 = room.state.players.get('session-1');
    const p2 = room.state.players.get('session-2');
    if (p1 && p2) {
      p1.x = 0;
      p1.z = 0;
      p1.rotationY = 0;
      p1.weapon = 'bow';
      p2.x = 0;
      p2.z = 8;
      p2.health = 26;
    }

    // Orphan release without prior draw must NOT spawn an arrow
    handlers.get(MESSAGE_TYPES.ATTACK)?.(host, { phase: 'release' });
    expect(room.state.projectiles.size).toBe(0);

    handlers.get(MESSAGE_TYPES.ATTACK)?.(host, { phase: 'start' });
    expect(p1?.action).toBe('bow_draw');
    expect(room.state.projectiles.size).toBe(0);

    handlers.get(MESSAGE_TYPES.ATTACK)?.(host, { phase: 'release' });
    expect(p1?.action).toBe('bow_release');
    expect(room.state.projectiles.size).toBe(1);

    // Step arrow forward until it strikes p2 (covers min quick-shot speed of 16 u/s)
    for (let i = 0; i < 12; i += 1) {
      tick(60);
    }

    expect(p2?.isAlive).toBe(false);
    expect(p2?.action).toBe('death');
    expect(room.state.phase).toBe('ended');
    expect(room.state.winnerSessionId).toBe('session-1');

    handlers.get(MESSAGE_TYPES.RESET_MATCH)?.(host);
    expect(room.state.phase).toBe('lobby');
    expect(room.state.winnerSessionId).toBe('');
    expect(p1?.isReady).toBe(false);
    expect(p1?.weapon).toBe('unarmed');
    expect(p2?.isAlive).toBe(true);
    expect(room.state.projectiles.size).toBe(0);
    expect(unlock).toHaveBeenCalledTimes(1);
  });

  it('allows unequipping and dropping base clothing, armor, and weapon slots', () => {
    const { room, handlers } = createRoomHarness();
    const client = makeClient('session-1');
    room.onJoin(client, { playerName: 'Alden' });
    const player = room.state.players.get('session-1');
    expect(player).toBeDefined();
    if (!player) return;

    player.equipment.hood = true;
    player.weapon = 'sword';
    const itemsBefore = room.state.items.size;

    // Base clothing slots can now be unequipped and dropped with full-body Base Character
    handlers.get(MESSAGE_TYPES.UNEQUIP_SLOT)?.(client, { slot: 'pants' });
    expect(player.equipment.pants).toBe(false);
    expect(player.inventory.length).toBe(1);
    expect(player.inventory[0].slot).toBe('pants');

    handlers.get(MESSAGE_TYPES.DROP_ITEM)?.(client, {
      source: 'equipped',
      slot: 'shoes',
    });
    expect(player.equipment.shoes).toBe(false);
    expect(room.state.items.size).toBe(itemsBefore + 1);

    // Armor and weapon slots remain removable
    handlers.get(MESSAGE_TYPES.UNEQUIP_SLOT)?.(client, { slot: 'hood' });
    expect(player.equipment.hood).toBe(false);
    expect(player.inventory.length).toBe(2);
    expect(player.inventory[1].slot).toBe('hood');

    handlers.get(MESSAGE_TYPES.DROP_ITEM)?.(client, {
      source: 'equipped',
      slot: 'weapon',
    });
    expect(player.weapon).toBe('unarmed');
    expect(room.state.items.size).toBe(itemsBefore + 2);
  });

  it('fires bow projectiles toward aimRotationY provided on attack release', () => {
    const { room, handlers, tick } = createRoomHarness();
    const host = makeClient('session-1');
    const guest = makeClient('session-2');
    room.onJoin(host, { playerName: 'Alden' });
    room.onJoin(guest, { playerName: 'Rowan' });
    readyAllAndStart(handlers, [host, guest], host, tick);

    const p1 = room.state.players.get('session-1');
    if (p1) {
      p1.weapon = 'bow';
      p1.rotationY = 0; // facing +Z initially
    }

    const aimEast = Math.PI / 2;
    handlers.get(MESSAGE_TYPES.ATTACK)?.(host, { phase: 'start', aimRotationY: aimEast });
    handlers.get(MESSAGE_TYPES.ATTACK)?.(host, { phase: 'release', aimRotationY: aimEast });

    expect(p1?.rotationY).toBeCloseTo(aimEast);
    const arrow = Array.from(room.state.projectiles.values())[0];
    expect(arrow).toBeDefined();
    expect(arrow?.rotationY).toBeCloseTo(aimEast);
  });

  it('allows looting weapon, armor, base clothes, and backpack items from fallen players until empty', () => {
    const { room, handlers, tick } = createRoomHarness();
    const host = makeClient('session-1');
    const victim = makeClient('session-2');
    room.onJoin(host, { playerName: 'Alden' });
    room.onJoin(victim, { playerName: 'Rowan' });
    readyAllAndStart(handlers, [host, victim], host, tick);

    const p1 = room.state.players.get('session-1');
    const p2 = room.state.players.get('session-2');
    expect(p1).toBeDefined();
    expect(p2).toBeDefined();
    if (!p1 || !p2) return;

    // Position players together and arm p2 with full starter clothes, armor, weapon, and backpack item.
    p1.x = 0;
    p1.z = 0;
    p1.weapon = 'unarmed';
    p1.equipment.hood = false;
    p1.equipment.shirt = false;
    p2.x = 1.2;
    p2.z = 0;
    p2.weapon = 'sword';
    p2.equipment.hood = true;
    p2.equipment.shirt = true;
    p2.equipment.pants = true;
    p2.equipment.shoes = true;
    p2.equipment.belt = true;

    const lootBow = p2.inventory.length;
    handlers.get(MESSAGE_TYPES.PICKUP_ITEM)?.(victim, {}); // no-op safety
    const invItem = p2.inventory;
    expect(lootBow).toBe(0);
    // Give victim a backpack item by unequipping a temporary armor piece.
    p2.equipment.shoulderArmor = true;
    handlers.get(MESSAGE_TYPES.UNEQUIP_SLOT)?.(victim, { slot: 'shoulderArmor' });
    expect(invItem.length).toBe(1);
    const backpackId = invItem[0].id;

    // Reject looting living player
    handlers.get(MESSAGE_TYPES.LOOT_PLAYER)?.(host, {
      targetSessionId: 'session-2',
      source: 'equipped',
      slot: 'weapon',
      autoEquip: true,
    });
    expect(p2.weapon).toBe('sword');

    // Eliminate victim (enters 'ended' phase in a 2-player lobby; corpse looting still allowed)
    p2.isAlive = false;
    p2.action = 'death';
    p2.health = 0;
    room.state.phase = 'ended';

    // Reject self-loot
    handlers.get(MESSAGE_TYPES.LOOT_PLAYER)?.(host, {
      targetSessionId: 'session-1',
      source: 'equipped',
      slot: 'pants',
    });
    expect(p1.equipment.pants).toBe(true);

    // Reject out-of-range loot
    p2.x = 10;
    handlers.get(MESSAGE_TYPES.LOOT_PLAYER)?.(host, {
      targetSessionId: 'session-2',
      source: 'equipped',
      slot: 'weapon',
      autoEquip: true,
    });
    expect(p2.weapon).toBe('sword');

    // Move back into loot range
    p2.x = 1.2;

    // Auto-equip weapon and empty shirt slot directly even if backpack is full
    handlers.get(MESSAGE_TYPES.LOOT_PLAYER)?.(host, {
      targetSessionId: 'session-2',
      source: 'equipped',
      slot: 'weapon',
      autoEquip: true,
    });
    expect(p1.weapon).toBe('sword');
    expect(p2.weapon).toBe('unarmed');

    handlers.get(MESSAGE_TYPES.LOOT_PLAYER)?.(host, {
      targetSessionId: 'session-2',
      source: 'equipped',
      slot: 'shirt',
      autoEquip: true,
    });
    expect(p1.equipment.shirt).toBe(true);
    expect(p2.equipment.shirt).toBe(false);

    // Auto-equip empty hood slot
    handlers.get(MESSAGE_TYPES.LOOT_PLAYER)?.(host, {
      targetSessionId: 'session-2',
      source: 'equipped',
      slot: 'hood',
      autoEquip: true,
    });
    expect(p1.equipment.hood).toBe(true);
    expect(p2.equipment.hood).toBe(false);

    // Occupied clothing slots (pants, shoes, belt) move into looter's backpack and strip victim bare
    for (const slot of ['pants', 'shoes', 'belt'] as const) {
      handlers.get(MESSAGE_TYPES.LOOT_PLAYER)?.(host, {
        targetSessionId: 'session-2',
        source: 'equipped',
        slot,
        autoEquip: true,
      });
      expect(p2.equipment[slot]).toBe(false);
    }

    // Loot victim's backpack item (fresh schema instance copied into looter's backpack)
    handlers.get(MESSAGE_TYPES.LOOT_PLAYER)?.(host, {
      targetSessionId: 'session-2',
      source: 'inventory',
      itemId: backpackId,
      autoEquip: false,
    });
    expect(p2.inventory.length).toBe(0);
    expect(p1.inventory.map((i) => i.slot)).toEqual([
      'pants',
      'shoes',
      'belt',
      'shoulderArmor',
    ]);
  });

  it('rejects corpse looting when looter backpack is full and slot is already occupied', () => {
    const { room, handlers, tick } = createRoomHarness();
    const host = makeClient('session-1');
    const victim = makeClient('session-2');
    room.onJoin(host, { playerName: 'Alden' });
    room.onJoin(victim, { playerName: 'Rowan' });
    readyAllAndStart(handlers, [host, victim], host, tick);

    const p1 = room.state.players.get('session-1');
    const p2 = room.state.players.get('session-2');
    if (!p1 || !p2) return;

    p1.x = 0;
    p1.z = 0;
    p2.x = 1;
    p2.z = 0;
    p2.isAlive = false;
    p2.action = 'death';
    p2.equipment.hood = false;
    p1.equipment.hood = false;
    p2.equipment.pants = true;
    p1.equipment.pants = true;

    // Fill looter's backpack to MAX_SLOTS (12) using a sword drop/pickup loop or unequip cycle
    for (let i = 0; i < 12; i += 1) {
      p1.weapon = 'sword';
      handlers.get(MESSAGE_TYPES.UNEQUIP_SLOT)?.(host, { slot: 'weapon' });
    }
    expect(p1.inventory.length).toBe(12);

    // Occupied slot with full backpack must fail safely
    handlers.get(MESSAGE_TYPES.LOOT_PLAYER)?.(host, {
      targetSessionId: 'session-2',
      source: 'equipped',
      slot: 'pants',
      autoEquip: true,
    });
    expect(p2.equipment.pants).toBe(true);
    expect(p1.inventory.length).toBe(12);

    // Empty slot with autoEquip still succeeds even when backpack is full
    p2.equipment.hood = true;
    handlers.get(MESSAGE_TYPES.LOOT_PLAYER)?.(host, {
      targetSessionId: 'session-2',
      source: 'equipped',
      slot: 'hood',
      autoEquip: true,
    });
    expect(p1.equipment.hood).toBe(true);
    expect(p2.equipment.hood).toBe(false);
    expect(p1.inventory.length).toBe(12);
  });

  it('places, updates, removes, and clears builder structures during active play', () => {
    const { room, handlers, tick } = createRoomHarness();
    const host = makeClient('session-1');
    room.onJoin(host, { playerName: 'Alden' });
    readyAllAndStart(handlers, [host], host, tick);

    // Reject unknown buildableId
    handlers.get(MESSAGE_TYPES.PLACE_STRUCTURE)?.(host, {
      buildableId: 'unknown_thing',
      x: 2,
      z: 2,
      rotationY: 0,
    });
    expect(room.state.structures.size).toBe(0);

    // Place a wood fence and clamp extreme coordinates to arena bounds
    handlers.get(MESSAGE_TYPES.PLACE_STRUCTURE)?.(host, {
      buildableId: 'wood_fence',
      x: 2,
      z: 4,
      rotationY: Math.PI / 2,
    });
    expect(room.state.structures.size).toBe(1);
    const placed = Array.from(room.state.structures.values())[0];
    expect(placed.buildableId).toBe('wood_fence');
    expect(placed.x).toBeCloseTo(2, 3);
    expect(placed.z).toBeCloseTo(4, 3);
    expect(placed.ownerSessionId).toBe('session-1');

    // Update position/rotation
    handlers.get(MESSAGE_TYPES.UPDATE_STRUCTURE)?.(host, {
      id: placed.id,
      x: -4,
      z: 6,
      rotationY: 0,
    });
    expect(room.state.structures.get(placed.id)?.x).toBeCloseTo(-4, 3);
    expect(room.state.structures.get(placed.id)?.z).toBeCloseTo(6, 3);
    expect(room.state.structures.get(placed.id)?.rotationY).toBeCloseTo(0, 3);

    // Place a second prop and delete the first
    handlers.get(MESSAGE_TYPES.PLACE_STRUCTURE)?.(host, {
      buildableId: 'wooden_crate',
      x: 0,
      z: 0,
      rotationY: 0,
    });
    expect(room.state.structures.size).toBe(2);

    handlers.get(MESSAGE_TYPES.REMOVE_STRUCTURE)?.(host, { id: placed.id });
    expect(room.state.structures.size).toBe(1);
    expect(room.state.structures.get(placed.id)).toBeUndefined();

    // Clear remaining structures
    handlers.get(MESSAGE_TYPES.CLEAR_STRUCTURES)?.(host);
    expect(room.state.structures.size).toBe(0);
  });

  it('blocks player movement through placed fences and rejects overlapping/player-blocking placements', () => {
    const { room, handlers, tick } = createRoomHarness();
    const host = makeClient('session-1');
    room.onJoin(host, { playerName: 'Alden' });
    readyAllAndStart(handlers, [host], host, tick);

    const p1 = room.state.players.get('session-1');
    expect(p1).toBeDefined();
    if (!p1) return;
    p1.x = 0;
    p1.z = 2.0;

    // Reject placing a fence directly on top of the player
    handlers.get(MESSAGE_TYPES.PLACE_STRUCTURE)?.(host, {
      buildableId: 'wood_fence',
      x: 0,
      z: 2.0,
      rotationY: 0,
    });
    expect(room.state.structures.size).toBe(0);

    // Place fence in front of the player at z = 0
    handlers.get(MESSAGE_TYPES.PLACE_STRUCTURE)?.(host, {
      buildableId: 'wood_fence',
      x: 0,
      z: 0,
      rotationY: 0,
    });
    expect(room.state.structures.size).toBe(1);

    // Reject duplicate overlapping fence at the same coordinates
    handlers.get(MESSAGE_TYPES.PLACE_STRUCTURE)?.(host, {
      buildableId: 'wood_fence',
      x: 0,
      z: 0,
      rotationY: 0,
    });
    expect(room.state.structures.size).toBe(1);

    // Sprint straight north (-Z) into the fence for ~1 second; player must stop on the near side.
    handlers.get(MESSAGE_TYPES.PLAYER_INPUT)?.(host, {
      forward: true,
      backward: false,
      left: false,
      right: false,
      jump: false,
      cameraYaw: 0,
    });
    for (let i = 0; i < 30; i += 1) {
      tick(33);
    }

    expect(p1.z).toBeGreaterThanOrEqual(0.67);
  });
});
