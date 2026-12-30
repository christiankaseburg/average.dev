import type { Client } from 'colyseus';
import { describe, expect, it, vi } from 'vitest';
import {
  CLIENT_COMMANDS,
  SERVER_EVENTS,
  getNpcArchetype,
} from '@average.dev/palisade-shared';
import { GameRoom } from '../rooms/GameRoom';

type MessageHandler = (client: Client, payload?: unknown) => void;

function createMockClient(sessionId: string): Client & {
  send: ReturnType<typeof vi.fn>;
  leave: ReturnType<typeof vi.fn>;
} {
  return {
    sessionId,
    send: vi.fn(),
    leave: vi.fn().mockResolvedValue(undefined),
  } as unknown as Client & {
    send: ReturnType<typeof vi.fn>;
    leave: ReturnType<typeof vi.fn>;
  };
}

function createTestableSurvivorRoom() {
  const room = new GameRoom();
  const handlers = new Map<string, MessageHandler>();
  let simulationCallback: ((deltaMs: number) => void) | null = null;
  const broadcastSpy = vi.fn();

  vi.spyOn(room, 'onMessage').mockImplementation((type, handler) => {
    handlers.set(String(type), handler as MessageHandler);
    return undefined as never;
  });
  vi.spyOn(room, 'setSimulationInterval').mockImplementation((callback) => {
    simulationCallback = callback as (deltaMs: number) => void;
    return undefined as never;
  });
  vi.spyOn(room, 'setPatchRate').mockImplementation(() => undefined);
  vi.spyOn(room, 'setMetadata').mockResolvedValue(undefined);
  vi.spyOn(room, 'broadcast').mockImplementation(broadcastSpy);
  vi.spyOn(room, 'disconnect').mockResolvedValue(undefined);

  room.onCreate({ gameName: 'Survivor Hold', gameMode: 'survivor' });

  const sendMessage = (type: string, client: Client, payload?: unknown) => {
    const handler = handlers.get(type);
    if (!handler) {
      throw new Error(`No handler registered for message "${type}"`);
    }
    handler(client, payload);
  };

  const tick = (deltaMs = 50, steps = 1) => {
    if (!simulationCallback) {
      throw new Error('Simulation interval not registered');
    }
    for (let i = 0; i < steps; i += 1) {
      simulationCallback(deltaMs);
    }
  };

  const host = createMockClient('host-1');
  const ally = createMockClient('ally-1');
  room.onJoin(host, { playerName: 'Leonidas' });
  room.onJoin(ally, { playerName: 'Kassandra' });
  sendMessage(CLIENT_COMMANDS.LOBBY_READY, host, { buildType: 'regular', ready: true });
  sendMessage(CLIENT_COMMANDS.LOBBY_READY, ally, { buildType: 'mage', ready: true });
  sendMessage(CLIENT_COMMANDS.LOBBY_START, host, {});

  const getKeep = () =>
    Array.from(room.state.structures.values()).find(
      (s) => s.structureId === 'medieval_keep'
    );

  const getCtx = () => room.getModeContext();

  return { room, host, ally, sendMessage, tick, broadcastSpy, getKeep, getCtx };
}

describe('SurvivorMode & NpcAiSystem', () => {
  it('snaps Medieval Keep to 3x3 center grid (0.5, 0.5), blocks building over it, and protects Keep from player edits', () => {
    const { room, host, sendMessage, getKeep } = createTestableSurvivorRoom();

    const keep = getKeep();
    expect(keep).toBeDefined();
    expect(keep?.x).toBe(0.5);
    expect(keep?.z).toBe(0.5);
    expect(keep?.hp).toBe(1000);
    expect(room.state.survivor.baseHp).toBe(1000);
    expect(room.state.survivor.baseMaxHp).toBe(1000);
    expect(room.state.survivor.wavePhase).toBe('prep');
    expect(room.state.survivor.waveNumber).toBe(1);
    expect(room.state.survivor.waveTimerSeconds).toBeGreaterThan(0);

    const hostState = room.state.players.get('host-1');
    const allyState = room.state.players.get('ally-1');
    expect(Math.hypot(hostState?.x ?? 0, hostState?.z ?? 0)).toBeGreaterThanOrEqual(3.0);
    expect(Math.hypot(allyState?.x ?? 0, allyState?.z ?? 0)).toBeGreaterThanOrEqual(3.0);

    // Players cannot place medieval_keep
    sendMessage(CLIENT_COMMANDS.BUILD_PLACE, host, {
      placements: [{ structureId: 'medieval_keep', x: 10, z: 10, rotationY: 0 }],
    });
    expect(
      Array.from(room.state.structures.values()).filter(
        (s) => s.structureId === 'medieval_keep'
      )
    ).toHaveLength(1);
    expect(host.send).toHaveBeenCalledWith(
      SERVER_EVENTS.BUILD_REJECTED,
      expect.objectContaining({ reason: 'disallowed_structure' })
    );

    // Players cannot build over any cell of the Keep's 3x3 footprint [-1, 2) x [-1, 2)
    host.send.mockClear();
    sendMessage(CLIENT_COMMANDS.BUILD_PLACE, host, {
      placements: [{ structureId: 'wood_wall', x: -0.5, z: 1.5, rotationY: 0 }],
    });
    expect(room.state.structures.size).toBe(1);
    expect(host.send).toHaveBeenCalledWith(
      SERVER_EVENTS.BUILD_REJECTED,
      expect.objectContaining({ reason: 'overlap' })
    );

    // Placing a wall flush outside the 3x3 footprint succeeds
    sendMessage(CLIENT_COMMANDS.BUILD_PLACE, host, {
      placements: [{ structureId: 'wood_wall', x: 2.5, z: 0.5, rotationY: 0 }],
    });
    expect(room.state.structures.size).toBe(2);

    // Players cannot delete medieval_keep
    if (!keep) {
      throw new Error('Expected keep to exist');
    }
    sendMessage(CLIENT_COMMANDS.BUILD_REMOVE, host, { structureId: keep.id });
    expect(getKeep()).toBeDefined();
  });

  it('ignores non-host WAVE_START_EARLY and lets party leader start Wave 1 immediately', () => {
    const { room, host, ally, sendMessage, tick } = createTestableSurvivorRoom();

    sendMessage(CLIENT_COMMANDS.WAVE_START_EARLY, ally, {});
    expect(room.state.survivor.wavePhase).toBe('prep');

    sendMessage(CLIENT_COMMANDS.WAVE_START_EARLY, host, {});
    expect(room.state.survivor.wavePhase).toBe('active');
    expect(room.state.survivor.waveNumber).toBe(1);
    expect(room.state.survivor.enemiesRemaining).toBeGreaterThan(0);

    tick(50, 10); // 0.5s -> initial spawn queue releases first NPC
    const hostiles = Array.from(room.state.npcs.values()).filter(
      (n) => n.role === 'attacker' || n.role === 'boss'
    );
    expect(hostiles.length).toBeGreaterThanOrEqual(1);
  });

  it('navigates open wood_gate cleanly and breaches closed wood_gate when base is sealed', () => {
    const { room, host, sendMessage, tick, getCtx } = createTestableSurvivorRoom();

    // Build a sealed 3x3 ring around (0,0) at radius 4 with a wood_gate on the north face (z=-4.5)
    const wallPlacements = [
      // South row (z = 4.5)
      ...[-4.5, -3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5, 4.5].map((x) => ({
        structureId: 'wood_wall',
        x,
        z: 4.5,
        rotationY: 0,
      })),
      // West col (x = -4.5)
      ...[-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5].map((z) => ({
        structureId: 'wood_wall',
        x: -4.5,
        z,
        rotationY: 0,
      })),
      // East col (x = 4.5)
      ...[-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5].map((z) => ({
        structureId: 'wood_wall',
        x: 4.5,
        z,
        rotationY: 0,
      })),
      // North row leaving 2-cell center gap at x=-0.5..0.5 (gate spans cells [-1..1] centered at x=0, z=-4.5)
      ...[-4.5, -3.5, -2.5, -1.5, 1.5, 2.5, 3.5, 4.5].map((x) => ({
        structureId: 'wood_wall',
        x,
        z: -4.5,
        rotationY: 0,
      })),
      { structureId: 'wood_gate', x: 0, z: -4.5, rotationY: 0 },
    ];
    sendMessage(CLIENT_COMMANDS.BUILD_PLACE, host, { placements: wallPlacements });

    const gate = Array.from(room.state.structures.values()).find(
      (s) => s.structureId === 'wood_gate'
    );
    expect(gate).toBeDefined();
    expect(gate?.interactionState).toBe('closed');

    // Move host away so NPC does not aggro player
    const hostState = room.state.players.get('host-1')!;
    const allyState = room.state.players.get('ally-1')!;
    hostState.x = 25;
    hostState.z = 25;
    allyState.x = -25;
    allyState.z = 25;

    // Spawn a goblin north of the closed gate
    const ctx = getCtx() as {
      spawnNpc: (p: { archetypeId: string; x: number; y?: number; z: number }) => { id: string } | null;
    };
    const goblin = ctx.spawnNpc({ archetypeId: 'npc_raider_goblin', x: 0, y: 0.5, z: -6.2 });
    expect(goblin).not.toBeNull();

    // Closed gate -> goblin attacks the gate until it takes damage
    const initialGateHp = gate!.hp;
    tick(50, 45);
    expect(gate!.hp).toBeLessThan(initialGateHp);

    // Open gate via OBJECT_INTERACT while standing nearby -> goblin walks right through
    hostState.x = 0;
    hostState.z = -3.0;
    sendMessage(CLIENT_COMMANDS.OBJECT_INTERACT, host, { objectId: gate!.id });
    expect(gate!.interactionState).toBe('open');
    const hpAfterOpen = gate!.hp;
    // Move player away again so goblin focuses on Keep pathing
    hostState.x = 25;
    hostState.z = 25;
    tick(50, 30);
    const goblinState = room.state.npcs.get(goblin!.id);
    expect(goblinState).toBeDefined();
    expect(goblinState!.z).toBeGreaterThan(-4.5);
    expect(gate!.hp).toBe(hpAfterOpen);
  });

  it('aggros nearby players and deals melee damage', () => {
    const { room, tick, broadcastSpy, getCtx } = createTestableSurvivorRoom();
    const hostState = room.state.players.get('host-1')!;
    hostState.x = 12;
    hostState.z = 0;
    const initialHp = hostState.hp;

    const ctx = getCtx() as {
      spawnNpc: (p: { archetypeId: string; x: number; y?: number; z: number }) => { id: string } | null;
    };
    const goblin = ctx.spawnNpc({ archetypeId: 'npc_raider_goblin', x: 14.5, y: 0.5, z: 0 });
    expect(goblin).not.toBeNull();

    tick(50, 45); // approaches and strikes player
    expect(hostState.hp).toBeLessThan(initialHp);
    expect(broadcastSpy).toHaveBeenCalledWith(
      SERVER_EVENTS.NPC_ATTACK,
      expect.objectContaining({ npcId: goblin!.id, targetId: 'host-1' })
    );
  });

  it('auto-garrisons npc_tower_archer on wood_tower, fires arrows clearing the tower AABB, and removes archer on tower deletion', () => {
    const { room, host, sendMessage, tick, broadcastSpy, getCtx } =
      createTestableSurvivorRoom();

    sendMessage(CLIENT_COMMANDS.BUILD_PLACE, host, {
      placements: [{ structureId: 'wood_tower', x: 8.5, z: 0.5, rotationY: 0 }],
    });
    const tower = Array.from(room.state.structures.values()).find(
      (s) => s.structureId === 'wood_tower'
    );
    expect(tower).toBeDefined();

    const archer = Array.from(room.state.npcs.values()).find(
      (n) => n.archetypeId === 'npc_tower_archer'
    );
    expect(archer).toBeDefined();
    expect(archer?.role).toBe('defender');
    expect(archer?.y).toBeCloseTo(3.3, 2);

    // Spawn a goblin within 18m range of the tower
    const ctx = getCtx() as {
      spawnNpc: (p: { archetypeId: string; x: number; y?: number; z: number }) => { id: string } | null;
    };
    const goblin = ctx.spawnNpc({ archetypeId: 'npc_raider_goblin', x: 16.5, y: 0.5, z: 0.5 });
    expect(goblin).not.toBeNull();
    const initialGoblinHp = room.state.npcs.get(goblin!.id)!.hp;

    // Move players far so goblin marches calmly toward Keep without diverting
    room.state.players.get('host-1')!.x = -30;
    room.state.players.get('ally-1')!.x = -30;

    tick(50, 50); // 2.5s -> archer aims, emits NPC_ATTACK, fires arrow clearing tower AABB, hits goblin
    expect(broadcastSpy).toHaveBeenCalledWith(
      SERVER_EVENTS.NPC_ATTACK,
      expect.objectContaining({ npcId: archer!.id, archetypeId: 'npc_tower_archer' })
    );
    const afterGoblin = room.state.npcs.get(goblin!.id);
    expect(!afterGoblin || afterGoblin.hp < initialGoblinHp).toBe(true);

    // Deleting the tower removes its garrisoned archer
    sendMessage(CLIENT_COMMANDS.BUILD_REMOVE, host, { structureId: tower!.id });
    expect(room.state.npcs.has(archer!.id)).toBe(false);
  });

  it('triggers Minotaur Boss Special_Attack shader event + AoE damage and ends in defeat when Keep is destroyed', () => {
    const { room, tick, broadcastSpy, getKeep, getCtx } = createTestableSurvivorRoom();
    const keep = getKeep()!;
    const hostState = room.state.players.get('host-1')!;
    hostState.x = 2.8;
    hostState.z = 0;

    const ctx = getCtx() as {
      spawnNpc: (p: { archetypeId: string; x: number; y?: number; z: number }) => { id: string } | null;
      damageStructure: (id: string, dmg: number, attackerId: string) => boolean;
    };
    const bossArch = getNpcArchetype('npc_minotaur_boss')!;
    const boss = ctx.spawnNpc({ archetypeId: 'npc_minotaur_boss', x: 3.5, y: 0.5, z: 0 });
    expect(boss).not.toBeNull();
    expect(room.state.npcs.get(boss!.id)?.hp).toBe(bossArch.maxHp);
    expect(room.state.npcs.get(boss!.id)?.maxHp).toBeGreaterThan(255); // uint16 verification

    // Advance past initial special cooldown (3.5s) + windup (0.85s)
    tick(50, 100);
    expect(broadcastSpy).toHaveBeenCalledWith(
      SERVER_EVENTS.NPC_SPECIAL_ATTACK,
      expect.objectContaining({
        npcId: boss!.id,
        effectId: 'boss_seismic_slam',
      })
    );
    expect(hostState.hp).toBeLessThan(100);

    // Destroy the Keep -> defeat
    ctx.damageStructure(keep.id, 9999, boss!.id);
    expect(room.state.survivor.wavePhase).toBe('defeat');
    expect(room.state.survivor.baseHp).toBe(0);
    expect(broadcastSpy).toHaveBeenCalledWith(
      SERVER_EVENTS.STRUCTURE_DESTROYED,
      expect.objectContaining({ structureId: keep.id, isCenterBase: true })
    );
  });

  it('keeps chasing smoothly during attack cooldown against a retreating player without flickering to idle', () => {
    const { room, tick, getCtx } = createTestableSurvivorRoom();
    const hostState = room.state.players.get('host-1')!;
    hostState.x = 12;
    hostState.z = 0;

    const ctx = getCtx() as {
      spawnNpc: (p: { archetypeId: string; x: number; y?: number; z: number }) => { id: string } | null;
    };
    const goblin = ctx.spawnNpc({ archetypeId: 'npc_raider_goblin', x: 13.5, y: 0.5, z: 0 });
    expect(goblin).not.toBeNull();
    const goblinState = room.state.npcs.get(goblin!.id)!;

    // Trigger first attack swing & resolve it
    tick(50, 14);
    const xAfterSwing = goblinState.x;

    // Player backs into the outer attack-range band (between innerStopRange ~0.97m and outerAttackRange ~1.73m)
    hostState.x = goblinState.x - 1.35;
    tick(50, 2);

    expect(goblinState.action).toBe('move');
    expect(goblinState.x).toBeLessThan(xAfterSwing);
  });

  it('clears wave queue, AI state, and keepStructureId when ending a match mid-wave', () => {
    const { room, host, sendMessage, tick } = createTestableSurvivorRoom();
    const keepCountBefore = Array.from(room.state.structures.values()).length;
    expect(keepCountBefore).toBeGreaterThanOrEqual(1);

    // Trigger wave start so waveDirector & aiSystem have active state
    sendMessage(CLIENT_COMMANDS.WAVE_START_EARLY, host, {});
    tick(100, 10);
    expect(room.state.survivor.wavePhase).toBe('active');

    // End game via room handler -> must call onMatchEnd and clear stale survivor state
    sendMessage(CLIENT_COMMANDS.LOBBY_END_GAME, host, {});

    expect(room.state.phase).toBe('lobby');
    expect(room.state.survivor.wavePhase).toBe('idle');
    expect(room.state.survivor.waveNumber).toBe(0);
    expect(room.state.survivor.enemiesRemaining).toBe(0);
    expect(room.state.survivor.baseHp).toBe(0);
    expect(room.state.npcs.size).toBe(0);
    expect(room.state.structures.size).toBe(0);
  });

  it('steps 4 players, 48 hostile NPCs, and ~200 structures with 6 archer towers well within 25ms avg tick', () => {
    const { room, sendMessage, tick, getCtx } = createTestableSurvivorRoom();

    // Add 2 more players (4 total)
    const p3 = createMockClient('ally-2');
    const p4 = createMockClient('ally-3');
    room.onJoin(p3, { playerName: 'Odysseus' });
    room.onJoin(p4, { playerName: 'Athena' });
    sendMessage(CLIENT_COMMANDS.LOBBY_READY, p3, { buildType: 'regular', ready: true });
    sendMessage(CLIENT_COMMANDS.LOBBY_READY, p4, { buildType: 'mage', ready: true });

    const ctx = getCtx();
    // Place ~200 structures: perimeter walls + 6 archer towers + gate
    const placements: Array<{ structureId: string; x: number; z: number; rotationY: number }> = [];
    for (let i = -20; i <= 20; i += 1) {
      placements.push({ structureId: 'wood_wall', x: i + 0.5, z: 12.5, rotationY: 0 });
      placements.push({ structureId: 'wood_wall', x: i + 0.5, z: -12.5, rotationY: 0 });
    }
    for (let j = -11; j <= 11; j += 1) {
      placements.push({ structureId: 'wood_wall', x: 20.5, z: j + 0.5, rotationY: Math.PI / 2 });
      placements.push({ structureId: 'wood_wall', x: -20.5, z: j + 0.5, rotationY: Math.PI / 2 });
    }
    for (let i = -18; i <= 18; i += 1) {
      if (i >= -1 && i <= 1) continue;
      placements.push({ structureId: 'wood_wall', x: i + 0.5, z: 16.5, rotationY: 0 });
      placements.push({ structureId: 'wood_wall', x: i + 0.5, z: -16.5, rotationY: 0 });
    }
    const towerCoords: Array<[number, number]> = [
      [-6.5, 6.5],
      [6.5, 6.5],
      [-6.5, -6.5],
      [6.5, -6.5],
      [0.5, 8.5],
      [0.5, -8.5],
    ];
    for (const [tx, tz] of towerCoords) {
      const tower = ctx.spawnStructure({ structureId: 'wood_tower', x: tx, z: tz, rotationY: 0 });
      expect(tower).not.toBeNull();
    }
    for (const p of placements) {
      ctx.spawnStructure({
        structureId: p.structureId,
        x: p.x,
        z: p.z,
        rotationY: p.rotationY,
      });
    }
    expect(room.state.structures.size).toBeGreaterThanOrEqual(190);

    // Spawn 48 hostile NPCs in a ring around the perimeter
    for (let i = 0; i < 48; i += 1) {
      const angle = (i / 48) * Math.PI * 2;
      const r = 24;
      ctx.spawnNpc({
        archetypeId: 'npc_raider_goblin',
        x: Math.cos(angle) * r,
        y: 0.5,
        z: Math.sin(angle) * r,
      });
    }

    // Warm-up tick (initial flow field build + spatial index build)
    tick(50, 2);

    const startMs = performance.now();
    tick(50, 40);
    const avgTickMs = (performance.now() - startMs) / 40;

    expect(avgTickMs).toBeLessThan(25);
  });

  it('fires coastal_watchtower and arcane_watchtower direct-fire turrets cleanly in Survivor Mode', () => {
    const { room, host, sendMessage, tick, broadcastSpy, getCtx } =
      createTestableSurvivorRoom();

    const ctx = getCtx() as {
      spawnNpc: (p: { archetypeId: string; x: number; y?: number; z: number }) => { id: string } | null;
    };

    for (const [structId, expectedVfx] of [
      ['coastal_watchtower', 'ballista_shot'],
      ['arcane_watchtower', 'arcane_tower_shot'],
    ] as const) {
      broadcastSpy.mockClear();
      sendMessage(CLIENT_COMMANDS.BUILD_PLACE, host, {
        placements: [{ structureId: structId, x: 10.5, z: 0.5, rotationY: 0 }],
      });
      const tower = Array.from(room.state.structures.values()).find(
        (s) => s.structureId === structId
      );
      expect(tower).toBeDefined();

      const target = ctx.spawnNpc({
        archetypeId: 'npc_raider_goblin',
        x: 20.5,
        y: 0.5,
        z: 0.5,
      });
      expect(target).not.toBeNull();
      const initialHp = room.state.npcs.get(target!.id)!.hp;

      // Move players far so turret handles target solo
      room.state.players.get('host-1')!.x = -30;
      room.state.players.get('ally-1')!.x = -30;

      tick(50, 40); // 2.0s -> turret aims, emits STRUCTURE_ATTACK, fires shot clearing 3x3 AABB
      expect(broadcastSpy).toHaveBeenCalledWith(
        SERVER_EVENTS.STRUCTURE_ATTACK,
        expect.objectContaining({
          structureId: tower!.id,
          structureTypeId: structId,
          fireVfxId: expectedVfx,
        })
      );
      const after = room.state.npcs.get(target!.id);
      expect(!after || after.hp < initialHp).toBe(true);

      sendMessage(CLIENT_COMMANDS.BUILD_REMOVE, host, { structureId: tower!.id });
      room.state.npcs.delete(target!.id);
    }
  });
});
