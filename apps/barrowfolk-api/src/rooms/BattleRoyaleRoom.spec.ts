import { describe, expect, it, vi } from 'vitest';
import type { Client } from 'colyseus';
import { MESSAGE_TYPES, type GameType } from '@average.dev/barrowfolk-shared';
import { BattleRoyaleRoom } from './BattleRoyaleRoom';

type MessageHandler = (client: Client, payload?: unknown) => void;

function createRoomHarness(gameType?: GameType) {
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

  room.onCreate({ lobbyName: '  Iron Barrow  ', maxPlayers: 8, gameType });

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
      p1.equipment.quiver = true;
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

    player.equipment.bodyArmor = true;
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
    handlers.get(MESSAGE_TYPES.UNEQUIP_SLOT)?.(client, { slot: 'bodyArmor' });
    expect(player.equipment.bodyArmor).toBe(false);
    expect(player.inventory.length).toBe(2);
    expect(player.inventory[1].slot).toBe('bodyArmor');

    handlers.get(MESSAGE_TYPES.DROP_ITEM)?.(client, {
      source: 'equipped',
      slot: 'weapon',
    });
    expect(player.weapon).toBe('unarmed');
    expect(room.state.items.size).toBe(itemsBefore + 2);
  });

  it('blocks bow draw and release when no quiver is equipped and cancels charge if quiver is removed mid-draw', () => {
    const { room, handlers, tick } = createRoomHarness();
    const host = makeClient('session-1');
    room.onJoin(host, { playerName: 'Alden' });
    readyAllAndStart(handlers, [host], host, tick);

    const p1 = room.state.players.get('session-1');
    expect(p1).toBeDefined();
    if (!p1) return;

    p1.weapon = 'bow';
    p1.equipment.quiver = false;

    handlers.get(MESSAGE_TYPES.ATTACK)?.(host, { phase: 'start' });
    expect(p1.action).toBe('idle');
    expect(room.state.projectiles.size).toBe(0);

    handlers.get(MESSAGE_TYPES.ATTACK)?.(host, { phase: 'release' });
    expect(room.state.projectiles.size).toBe(0);

    // Equip quiver -> draw begins -> unequip mid-draw -> release spawns no projectile
    p1.equipment.quiver = true;
    handlers.get(MESSAGE_TYPES.ATTACK)?.(host, { phase: 'start' });
    expect(p1.action).toBe('bow_draw');

    handlers.get(MESSAGE_TYPES.UNEQUIP_SLOT)?.(host, { slot: 'quiver' });
    expect(p1.equipment.quiver).toBe(false);
    expect(p1.action).toBe('idle');

    handlers.get(MESSAGE_TYPES.ATTACK)?.(host, { phase: 'release' });
    expect(room.state.projectiles.size).toBe(0);

    // Equip quiver -> draw begins -> drop mid-draw -> release spawns no projectile
    p1.equipment.quiver = true;
    handlers.get(MESSAGE_TYPES.ATTACK)?.(host, { phase: 'start' });
    expect(p1.action).toBe('bow_draw');

    handlers.get(MESSAGE_TYPES.DROP_ITEM)?.(host, { source: 'equipped', slot: 'quiver' });
    expect(p1.equipment.quiver).toBe(false);
    expect(p1.action).toBe('idle');

    handlers.get(MESSAGE_TYPES.ATTACK)?.(host, { phase: 'release' });
    expect(room.state.projectiles.size).toBe(0);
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
      p1.equipment.quiver = true;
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
    p1.equipment.bodyArmor = false;
    p1.equipment.shirt = false;
    p2.x = 1.2;
    p2.z = 0;
    p2.weapon = 'sword';
    p2.equipment.bodyArmor = true;
    p2.equipment.shirt = true;
    p2.equipment.pants = true;
    p2.equipment.shoes = true;
    p2.equipment.belt = true;

    const lootBow = p2.inventory.length;
    handlers.get(MESSAGE_TYPES.PICKUP_ITEM)?.(victim, {}); // no-op safety
    const invItem = p2.inventory;
    expect(lootBow).toBe(0);
    // Give victim a backpack item by unequipping a temporary armor piece.
    p2.equipment.legArmor = true;
    handlers.get(MESSAGE_TYPES.UNEQUIP_SLOT)?.(victim, { slot: 'legArmor' });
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

    // Auto-equip empty bodyArmor slot
    handlers.get(MESSAGE_TYPES.LOOT_PLAYER)?.(host, {
      targetSessionId: 'session-2',
      source: 'equipped',
      slot: 'bodyArmor',
      autoEquip: true,
    });
    expect(p1.equipment.bodyArmor).toBe(true);
    expect(p2.equipment.bodyArmor).toBe(false);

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
      'legArmor',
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
    p2.equipment.bodyArmor = false;
    p1.equipment.bodyArmor = false;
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
    p2.equipment.bodyArmor = true;
    handlers.get(MESSAGE_TYPES.LOOT_PLAYER)?.(host, {
      targetSessionId: 'session-2',
      source: 'equipped',
      slot: 'bodyArmor',
      autoEquip: true,
    });
    expect(p1.equipment.bodyArmor).toBe(true);
    expect(p2.equipment.bodyArmor).toBe(false);
    expect(p1.inventory.length).toBe(12);
  });

  it('places, updates, removes, and clears builder structures during active Playground play', () => {
    const { room, handlers, tick } = createRoomHarness('playground');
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

    // Place a second structure and delete the first
    handlers.get(MESSAGE_TYPES.PLACE_STRUCTURE)?.(host, {
      buildableId: 'ballista_tower',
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

  it('rejects builder placement commands in battle_royale mode', () => {
    const { room, handlers, tick } = createRoomHarness('battle_royale');
    const host = makeClient('session-1');
    room.onJoin(host, { playerName: 'Alden' });
    readyAllAndStart(handlers, [host], host, tick);

    handlers.get(MESSAGE_TYPES.PLACE_STRUCTURE)?.(host, {
      buildableId: 'wood_fence',
      x: 2,
      z: 4,
      rotationY: 0,
    });
    expect(room.state.structures.size).toBe(0);
  });

  it('blocks player movement through placed fences and rejects overlapping/player-blocking placements', () => {
    const { room, handlers, tick } = createRoomHarness('playground');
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

describe('Multi-Game-Type & Zombie Defense', () => {
  function createCustomRoomHarness(options: {
    lobbyName?: string;
    gameType?: GameType;
    maxPlayers?: number;
  }) {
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

    room.onCreate(options);
    return {
      room,
      handlers,
      setMetadata,
      tick: (deltaTimeMs: number) => simulationCallback?.(deltaTimeMs),
    };
  }

  it('clamps zombie_defense maxPlayers to 4 and supports host switching modes and kicking over-capacity players', () => {
    const { room, handlers } = createCustomRoomHarness({
      lobbyName: 'Keep',
      gameType: 'battle_royale',
      maxPlayers: 8,
    });
    const host = makeClient('s-1');
    const guests = [makeClient('s-2'), makeClient('s-3'), makeClient('s-4'), makeClient('s-5')];
    room.onJoin(host, { playerName: 'Host' });
    guests.forEach((g, i) => room.onJoin(g, { playerName: `Guest${i}` }));

    for (const c of [host, ...guests]) {
      handlers.get(MESSAGE_TYPES.SET_READY)?.(c, { assetsLoaded: true, isReady: true });
    }

    // Host switches to zombie_defense -> clamps cap to 4, keeps 5 connected, blocks start.
    handlers.get(MESSAGE_TYPES.SET_GAME_SETTINGS)?.(host, {
      gameType: 'zombie_defense',
      maxPlayers: 16,
    });
    expect(room.state.gameType).toBe('zombie_defense');
    expect(room.state.maxPlayers).toBe(4);
    expect(room.maxClients).toBe(4);
    expect(room.state.players.size).toBe(5);

    handlers.get(MESSAGE_TYPES.START_MATCH)?.(host);
    expect(room.state.phase).toBe('lobby');

    // Non-host cannot kick or change settings.
    handlers.get(MESSAGE_TYPES.KICK_PLAYER)?.(guests[0], { targetSessionId: 's-5' });
    expect(room.state.players.size).toBe(5);

    // Host kicks one player -> now 4 / 4, match can start.
    handlers.get(MESSAGE_TYPES.KICK_PLAYER)?.(host, { targetSessionId: 's-5' });
    expect(room.state.players.size).toBe(4);

    handlers.get(MESSAGE_TYPES.START_MATCH)?.(host);
    expect(room.state.phase).toBe('countdown');
  });

  it('supports solo zombie defense loop: harvest, resource-gated build, fast spawn, wave clear, and defeat', () => {
    const { room, handlers, tick } = createCustomRoomHarness({
      lobbyName: 'Solo Keep',
      gameType: 'zombie_defense',
      maxPlayers: 1,
    });
    const host = makeClient('solo-1');
    room.onJoin(host, { playerName: 'Alden' });
    readyAllAndStart(handlers, [host], host, tick);

    const player = room.state.players.get('solo-1');
    expect(player).toBeDefined();
    if (!player) return;

    expect(room.state.phase).toBe('playing');
    expect(room.state.waveNumber).toBe(1);
    expect(room.state.wavePhase).toBe('prep');
    expect(player.weapon).toBe('sword');
    expect(player.inventory.some((i) => i.weapon === 'hatchet')).toBe(true);
    expect(player.inventory.some((i) => i.weapon === 'pickaxe')).toBe(true);
    expect(player.inventory.some((i) => i.weapon === 'bow')).toBe(true);
    expect(player.inventory.some((i) => i.slot === 'quiver')).toBe(true);
    expect(room.state.resourceNodes.size).toBeGreaterThan(0);

    // Cannot build wood_fence without 2 wood
    handlers.get(MESSAGE_TYPES.PLACE_STRUCTURE)?.(host, {
      buildableId: 'wood_fence',
      x: 4,
      z: 4,
      rotationY: 0,
    });
    expect(room.state.structures.size).toBe(0);

    // Move next to a wood node, equip hatchet (2x wood yield), and harvest via message
    const woodNode = Array.from(room.state.resourceNodes.values()).find(
      (n) => n.resourceType === 'wood'
    );
    expect(woodNode).toBeDefined();
    if (!woodNode) return;
    player.x = woodNode.x;
    player.z = woodNode.z + 1;
    handlers.get(MESSAGE_TYPES.EQUIP_LOADOUT)?.(host, { weapon: 'hatchet' });
    handlers.get(MESSAGE_TYPES.HARVEST_RESOURCE)?.(host, { nodeId: woodNode.id });
    expect(player.resources.wood).toBe(2);

    // Now placing wood_fence succeeds and deducts 2 wood
    handlers.get(MESSAGE_TYPES.PLACE_STRUCTURE)?.(host, {
      buildableId: 'wood_fence',
      x: 4,
      z: 4,
      rotationY: 0,
    });
    expect(room.state.structures.size).toBe(1);
    expect(player.resources.wood).toBe(0);
    const placed = Array.from(room.state.structures.values())[0];
    expect(placed.health).toBe(120);
    expect(placed.maxHealth).toBe(120);

    // Removing during prep refunds 100% wood
    handlers.get(MESSAGE_TYPES.REMOVE_STRUCTURE)?.(host, { id: placed.id });
    expect(room.state.structures.size).toBe(0);
    expect(player.resources.wood).toBe(2);

    // Fast spawn triggers combat wave immediately
    handlers.get(MESSAGE_TYPES.START_WAVE_EARLY)?.(host);
    expect(room.state.wavePhase).toBe('combat');
    expect(room.state.npcs.size).toBe(4);
    expect(room.state.zombiesRemaining).toBe(4);

    // Defeat all zombies via melee -> advances to Day 2 prep phase
    handlers.get(MESSAGE_TYPES.EQUIP_LOADOUT)?.(host, { weapon: 'sword' });
    for (const npc of Array.from(room.state.npcs.values())) {
      npc.health = 1;
      const runtimeNpc = (room as unknown as { activeNpcs: Map<string, { health: number; isAlive: boolean }> }).activeNpcs.get(npc.id);
      if (runtimeNpc) {
        runtimeNpc.health = 1;
        runtimeNpc.isAlive = false;
      }
    }
    tick(100);
    expect(room.state.waveNumber).toBe(2);
    expect(room.state.wavePhase).toBe('prep');

    // Start Day 2 wave and let all players die -> match ends
    handlers.get(MESSAGE_TYPES.START_WAVE_EARLY)?.(host);
    player.isAlive = false;
    player.health = 0;
    tick(100);
    expect(room.state.phase).toBe('ended');
  });

  it('keeps playground unlocked for drop-in players, spawns NPCs/items, replenishes nodes, and auto-revives', () => {
    const { room, handlers, lock, tick } = createRoomHarness('playground');
    const host = makeClient('s-1');
    room.onJoin(host, { playerName: 'DevHost' });
    readyAllAndStart(handlers, [host], host, tick);

    expect(room.state.phase).toBe('playing');
    expect(room.state.arenaSize).toBe(80);
    expect(room.state.resourceNodes.size).toBe(24);
    expect(lock).not.toHaveBeenCalled();

    // Drop in a second player mid-session
    const dropIn = makeClient('s-2');
    room.onJoin(dropIn, { playerName: 'DevGuest' });
    const p2 = room.state.players.get('s-2');
    expect(p2).toBeDefined();
    expect(p2?.isAlive).toBe(true);
    expect(p2?.weapon).toBe('sword');
    expect(p2?.inventory.length).toBeGreaterThanOrEqual(4);

    // Spawn test NPCs and gear
    handlers.get(MESSAGE_TYPES.SPAWN_PLAYGROUND_NPC)?.(host, {
      npcType: 'minotaur_boss',
      x: 4,
      z: 4,
    });
    expect(room.state.npcs.size).toBe(1);
    expect(Array.from(room.state.npcs.values())[0].npcType).toBe('minotaur_boss');

    handlers.get(MESSAGE_TYPES.SPAWN_PLAYGROUND_ITEM)?.(host, {
      kind: 'weapon',
      weapon: 'bow',
      x: -2,
      z: 2,
    });
    expect(room.state.items.size).toBe(1);

    // Deplete a resource node and replenish via Playground action
    const firstNode = Array.from(room.state.resourceNodes.values())[0];
    firstNode.remaining = 0;
    handlers.get(MESSAGE_TYPES.PLAYGROUND_ACTION)?.(host, {
      action: 'replenish_resources',
    });
    expect(firstNode.remaining).toBe(firstNode.maxAmount);

    // Clear NPCs and items
    handlers.get(MESSAGE_TYPES.PLAYGROUND_ACTION)?.(host, {
      action: 'clear_npcs',
    });
    handlers.get(MESSAGE_TYPES.PLAYGROUND_ACTION)?.(host, {
      action: 'clear_items',
    });
    expect(room.state.npcs.size).toBe(0);
    expect(room.state.items.size).toBe(0);

    // Eliminating a player does not end Playground and auto-revives
    const p1 = room.state.players.get('s-1');
    expect(p1).toBeDefined();
    if (!p1) return;
    p1.isAlive = false;
    p1.health = 0;
    tick(100);
    expect(room.state.phase).toBe('playing');

    handlers.get(MESSAGE_TYPES.PLAYGROUND_ACTION)?.(host, {
      action: 'heal_player',
    });
    expect(p1.isAlive).toBe(true);
    expect(p1.health).toBe(p1.maxHealth);
  });

  it('supports continuous Hold [E] harvesting across ticks, cancels on stop or movement, and ends on depletion', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
      const { room, handlers, tick } = createRoomHarness('zombie_defense');
      const host = makeClient('s-1');
      room.onJoin(host, { playerName: 'Gatherer' });
      readyAllAndStart(handlers, [host], host, tick);

      const player = room.state.players.get('s-1');
      const woodNode = Array.from(room.state.resourceNodes.values()).find(
        (n) => n.resourceType === 'wood'
      );
      expect(player).toBeDefined();
      expect(woodNode).toBeDefined();
      if (!player || !woodNode) return;

      player.x = woodNode.x;
      player.z = woodNode.z + 1;
      handlers.get(MESSAGE_TYPES.EQUIP_LOADOUT)?.(host, { weapon: 'hatchet' });

      // Start holding E -> immediate first strike (+2 wood) and keeps action in 'chop'
      handlers.get(MESSAGE_TYPES.HARVEST_RESOURCE)?.(host, {
        nodeId: woodNode.id,
        phase: 'start',
      });
      expect(player.resources.wood).toBe(2);
      expect(player.action).toBe('chop');

      // Advance one full harvest cycle (650ms) -> second strike (+2 wood)
      vi.advanceTimersByTime(660);
      tick(33);
      expect(player.resources.wood).toBe(4);
      expect(player.action).toBe('chop');

      // Releasing E stops further strikes after current cycle
      handlers.get(MESSAGE_TYPES.HARVEST_RESOURCE)?.(host, { phase: 'stop' });
      vi.advanceTimersByTime(700);
      tick(33);
      expect(player.resources.wood).toBe(4);

      // Start holding E again and verify movement cancels immediately
      woodNode.remaining = woodNode.maxAmount;
      handlers.get(MESSAGE_TYPES.HARVEST_RESOURCE)?.(host, {
        nodeId: woodNode.id,
        phase: 'start',
      });
      expect(player.resources.wood).toBe(6);
      handlers.get(MESSAGE_TYPES.PLAYER_INPUT)?.(host, {
        forward: true,
        backward: false,
        left: false,
        right: false,
        jump: false,
      });
      vi.advanceTimersByTime(100);
      tick(33);
      expect(player.action).not.toBe('chop');
      vi.advanceTimersByTime(700);
      tick(33);
      expect(player.resources.wood).toBe(6);

      // Start holding E on a nearly depleted stone node -> stops automatically when remaining reaches 0
      const stoneNode = Array.from(room.state.resourceNodes.values()).find(
        (n) => n.resourceType === 'stone'
      );
      expect(stoneNode).toBeDefined();
      if (!stoneNode) return;
      handlers.get(MESSAGE_TYPES.PLAYER_INPUT)?.(host, {
        forward: false,
        backward: false,
        left: false,
        right: false,
        jump: false,
      });
      player.x = stoneNode.x;
      player.z = stoneNode.z + 1;
      stoneNode.remaining = 2;
      handlers.get(MESSAGE_TYPES.EQUIP_LOADOUT)?.(host, { weapon: 'pickaxe' });
      handlers.get(MESSAGE_TYPES.HARVEST_RESOURCE)?.(host, {
        nodeId: stoneNode.id,
        phase: 'start',
      });
      expect(stoneNode.remaining).toBe(0);
      expect(player.resources.stone).toBe(2);

      // Analog joystick and click-to-move inputs also cancel active repeating harvest sessions.
      woodNode.remaining = woodNode.maxAmount;
      player.x = woodNode.x;
      player.z = woodNode.z + 1;
      handlers.get(MESSAGE_TYPES.EQUIP_LOADOUT)?.(host, { weapon: 'hatchet' });
      handlers.get(MESSAGE_TYPES.HARVEST_RESOURCE)?.(host, {
        nodeId: woodNode.id,
        phase: 'start',
      });
      expect(player.action).toBe('chop');
      const woodAfterStart = player.resources.wood;

      handlers.get(MESSAGE_TYPES.PLAYER_INPUT)?.(host, {
        forward: false,
        backward: false,
        left: false,
        right: false,
        jump: false,
        moveX: 0.8,
        moveZ: 0,
      });
      vi.advanceTimersByTime(100);
      tick(33);
      expect(player.action).not.toBe('chop');
      vi.advanceTimersByTime(700);
      tick(33);
      expect(player.resources.wood).toBe(woodAfterStart);

      handlers.get(MESSAGE_TYPES.PLAYER_INPUT)?.(host, {
        forward: false,
        backward: false,
        left: false,
        right: false,
        jump: false,
      });
      player.x = woodNode.x;
      player.z = woodNode.z + 1;
      handlers.get(MESSAGE_TYPES.HARVEST_RESOURCE)?.(host, {
        nodeId: woodNode.id,
        phase: 'start',
      });
      expect(player.action).toBe('chop');
      const woodBeforeClickMove = player.resources.wood;

      handlers.get(MESSAGE_TYPES.PLAYER_INPUT)?.(host, {
        forward: false,
        backward: false,
        left: false,
        right: false,
        jump: false,
        moveTargetX: woodNode.x + 10,
        moveTargetZ: woodNode.z + 10,
      });
      vi.advanceTimersByTime(100);
      tick(33);
      expect(player.action).not.toBe('chop');
      vi.advanceTimersByTime(700);
      tick(33);
      expect(player.resources.wood).toBe(woodBeforeClickMove);
    } finally {
      vi.useRealTimers();
    }
  });
});
