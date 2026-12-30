import { describe, expect, it, vi } from 'vitest';
import {
  PLAYER_MAX_HP,
  SERVER_EVENTS,
  TD_STARTING_GOLD,
  buildStructureColliders,
  createProjectileState,
  getMapDefinition,
  getNpcArchetype,
  getProjectileDefinition,
  getStructureDefinition,
  stepProjectileSimulation,
} from '@average.dev/palisade-shared';
import type { GameModeContext, SpawnNpcParams, SpawnStructureParams } from './GameModeHandler';
import { TowerDefenseMode } from './TowerDefenseMode';
import {
  GameState,
  NpcSchema,
  PlayerSchema,
  StructureSchema,
} from '../rooms/schema/GameState';

function makePlayer(sessionId: string, name: string, joinOrder: number): PlayerSchema {
  const p = new PlayerSchema();
  p.sessionId = sessionId;
  p.name = name;
  p.joinOrder = joinOrder;
  p.hasChosenBuild = true;
  p.ready = true;
  p.alive = true;
  p.hp = PLAYER_MAX_HP;
  p.maxHp = PLAYER_MAX_HP;
  return p;
}

function createTdContext() {
  const state = new GameState();
  state.gameMode = 'tower_defense';
  state.phase = 'playing';
  state.mapId = 'quadrant_citadel';
  const map = getMapDefinition('quadrant_citadel')!;
  let structSeq = 0;
  let npcSeq = 0;
  const events: Array<{ event: string; payload: unknown }> = [];

  const ctx: GameModeContext = {
    state,
    map,
    syncMapResources: vi.fn(),
    broadcastSystemMessage: vi.fn(),
    broadcastEvent: (event, payload) => {
      events.push({ event, payload });
    },
    spawnStructure: (params: SpawnStructureParams) => {
      const def = getStructureDefinition(params.structureId);
      if (!def) return null;
      structSeq += 1;
      const s = new StructureSchema();
      s.id = `struct_${structSeq}`;
      s.structureId = params.structureId;
      s.x = params.x;
      s.z = params.z;
      s.rotationY = params.rotationY ?? 0;
      s.ownerSessionId = params.ownerSessionId ?? 'system';
      s.hp = def.maxHp;
      s.maxHp = def.maxHp;
      s.sectorIndex = params.sectorIndex ?? -1;
      s.accentColor = params.accentColor ?? '';
      state.structures.set(s.id, s);
      return s;
    },
    damageStructure: vi.fn(() => false),
    spawnNpc: (params: SpawnNpcParams) => {
      const arch = getNpcArchetype(params.archetypeId);
      if (!arch) return null;
      npcSeq += 1;
      const n = new NpcSchema();
      n.id = `npc_${npcSeq}`;
      n.name = params.name ?? arch.name;
      n.archetypeId = arch.id;
      n.role = arch.role;
      n.action = 'idle';
      n.x = params.x;
      n.y = params.y ?? 0.5;
      n.z = params.z;
      n.rotationY = params.rotationY ?? 0;
      n.hp = Math.round(arch.maxHp * (params.hpMultiplier ?? 1));
      n.maxHp = n.hp;
      n.alive = true;
      n.sectorIndex = params.sectorIndex ?? -1;
      state.npcs.set(n.id, n);
      return n;
    },
    removeNpc: (id) => {
      state.npcs.delete(id);
    },
    spawnProjectile: vi.fn(),
    damagePlayer: vi.fn(),
    setPlayerSpectating: (sid, spec) => {
      const p = state.players.get(sid);
      if (p) p.spectating = spec;
    },
    getStructureColliders: () => [],
    getMapCollision: () => ({
      movementBoxes: [],
      movementCircles: [],
      projectileBoxes: [],
      buildBlockerRanges: [],
    }),
    collectStructureSnapshots: () => {
      const out: Array<{
        id: string;
        structureId: string;
        x: number;
        y: number;
        z: number;
        rotationY: number;
        ownerSessionId: string;
        createdAt: number;
        sectorIndex?: number;
      }> = [];
      state.structures.forEach((s) => {
        out.push({
          id: s.id,
          structureId: s.structureId,
          x: s.x,
          y: 0,
          z: s.z,
          rotationY: s.rotationY,
          ownerSessionId: s.ownerSessionId,
          createdAt: s.createdAt,
          sectorIndex: s.sectorIndex >= 0 ? s.sectorIndex : undefined,
        });
      });
      return out;
    },
  };

  return { state, map, ctx, events };
}

describe('TowerDefenseMode', () => {
  it('assigns sectors, starting gold, player-colored Citadels, and validates sector-bounded building + upgrades + refunds', () => {
    const mode = new TowerDefenseMode();
    const { state, map, ctx } = createTdContext();
    state.players.set('p1', makePlayer('p1', 'Athena', 0));
    state.players.set('p2', makePlayer('p2', 'Ares', 1));
    state.hostSessionId = 'p1';

    mode.onMatchStart(ctx);
    mode.onArenaReady(ctx);

    const td1 = state.towerDefense.players.get('p1')!;
    const td2 = state.towerDefense.players.get('p2')!;
    expect(td1.gold).toBe(TD_STARTING_GOLD);
    expect(td2.gold).toBe(TD_STARTING_GOLD);
    expect(td1.sectorIndex).toBe(0);
    expect(td2.sectorIndex).toBe(1);
    expect(state.structures.size).toBe(2);

    // Reject placement outside player 1's sector
    const sec0 = map.sectors![0];
    const sec1 = map.sectors![1];
    const outsideRes = mode.validateStructurePlacements(ctx, 'p1', [
      {
        structureId: 'wood_wall',
        x: sec1.buildBounds.minX + 4,
        z: sec1.buildBounds.minZ + 4,
        rotationY: 0,
      },
    ]);
    expect(outsideRes.accepted).toHaveLength(0);
    expect(outsideRes.rejectedReason).toBe('outside_sector');

    // Accept placement inside player 1's sector and deduct gold
    const validRes = mode.validateStructurePlacements(ctx, 'p1', [
      {
        structureId: 'wood_wall',
        x: sec0.buildBounds.minX + 4,
        z: sec0.buildBounds.minZ + 4,
        rotationY: 0,
      },
    ]);
    expect(validRes.accepted).toHaveLength(1);
    const wall = ctx.spawnStructure({
      structureId: 'wood_wall',
      x: validRes.accepted[0].x,
      z: validRes.accepted[0].z,
      ownerSessionId: 'p1',
      sectorIndex: 0,
    })!;
    mode.onStructuresPurchased(ctx, 'p1', [wall]);
    expect(td1.gold).toBe(TD_STARTING_GOLD - 50);

    // Upgrade T1 wood_wall -> T2 maritime_wall for discounted 30g
    const upgRes = mode.handleUpgradeStructures(ctx, 'p1', [wall.id]);
    expect(upgRes.upgradedIds).toEqual([wall.id]);
    expect(wall.structureId).toBe('maritime_wall');
    expect(wall.maxHp).toBe(getStructureDefinition('maritime_wall')!.maxHp);
    expect(td1.gold).toBe(TD_STARTING_GOLD - 50 - 30);

    // Batch remove refunds gold (70% during prep)
    const refund = mode.onStructuresBatchRemoved(ctx, 'p1', [wall]);
    expect(refund).toBe(Math.round(80 * 0.7));
    expect(td1.gold).toBe(TD_STARTING_GOLD - 50 - 30 + refund);
  });

  it('starts wave with spawnGateOpen=true, applies frontal blocks, awards kill gold, and ends properly in solo vs multiplayer', () => {
    const mode = new TowerDefenseMode();
    const { state, ctx } = createTdContext();
    state.players.set('p1', makePlayer('p1', 'SoloHero', 0));
    state.hostSessionId = 'p1';
    mode.onMatchStart(ctx);

    expect(state.towerDefense.spawnGateOpen).toBe(false);
    mode.onEarlyStartWave(ctx, 'p1');
    expect(state.towerDefense.wavePhase).toBe('active');
    expect(state.towerDefense.spawnGateOpen).toBe(true);

    // Step enough time to spawn first wave NPC
    mode.step(ctx, 1.0, 1000);
    const spawned = Array.from(state.npcs.values()).find((n) => n.role === 'attacker');
    expect(spawned).toBeDefined();

    // Kill awards gold bounty
    const goldBefore = state.towerDefense.players.get('p1')!.gold;
    mode.onNpcKilled(ctx, spawned!.id, 'p1');
    expect(state.towerDefense.players.get('p1')!.gold).toBeGreaterThan(goldBefore);

    // Footman blocks frontal light melee
    const footman = ctx.spawnNpc({
      archetypeId: 'npc_footman',
      x: 0,
      z: 0,
      rotationY: 0,
      sectorIndex: 0,
    })!;
    const blockMod = mode.modifyIncomingNpcDamage(ctx, footman, 'p1', 100, {
      isProjectile: false,
      attackerPos: { x: 0, y: 0.5, z: 4 },
    });
    expect(blockMod.blocked).toBe(true);
    expect(blockMod.damage).toBeLessThan(100);

    // Tower Shield Bearer blocks frontal projectiles
    const shield = ctx.spawnNpc({
      archetypeId: 'npc_tower_shield_bearer',
      x: 0,
      z: 0,
      rotationY: 0,
      sectorIndex: 0,
    })!;
    const shieldMod = mode.modifyIncomingNpcDamage(ctx, shield, 'p1', 100, {
      isProjectile: true,
      attackerPos: { x: 0, y: 0.5, z: 6 },
    });
    expect(shieldMod.blocked).toBe(true);
    expect(shieldMod.damage).toBeLessThan(50);

    // Solo player death ends in defeat
    mode.onPlayerEliminated(ctx, 'p1', footman.id);
    expect(state.towerDefense.wavePhase).toBe('defeat');
    expect(state.towerDefense.players.get('p1')!.eliminated).toBe(true);

    // Clean reset restores idle lobby state
    mode.onMatchEnd(ctx);
    expect(state.towerDefense.wavePhase).toBe('idle');
    expect(state.towerDefense.players.size).toBe(0);
  });

  it('declares last player standing the winner in 2+ player matches', () => {
    const mode = new TowerDefenseMode();
    const { state, ctx } = createTdContext();
    state.players.set('p1', makePlayer('p1', 'Athena', 0));
    state.players.set('p2', makePlayer('p2', 'Ares', 1));
    state.hostSessionId = 'p1';
    mode.onMatchStart(ctx);

    mode.onPlayerEliminated(ctx, 'p2', 'npc_1');
    expect(state.towerDefense.wavePhase).toBe('victory');
    expect(state.towerDefense.winnerSessionId).toBe('p1');
    expect(state.towerDefense.winnerName).toBe('Athena');
    expect(state.towerDefense.players.get('p2')!.eliminated).toBe(true);
  });

  it('fires all 3 tower tiers strictly outside their 3x3 AABBs so projectiles deal real damage', () => {
    const mode = new TowerDefenseMode();
    const { state, map, ctx, events } = createTdContext();
    state.players.set('p1', makePlayer('p1', 'Athena', 0));
    state.hostSessionId = 'p1';
    mode.onMatchStart(ctx);
    mode.onEarlyStartWave(ctx, 'p1');

    const sec0 = map.sectors![0];
    const towerX = 0.5;
    const towerZ = -24.5;
    const targetX = 0.5;
    const targetZ = -34.5;

    const spawnedProjectiles: Array<{
      ownerId: string;
      definitionId: string;
      origin: { x: number; y: number; z: number };
      direction: { x: number; y: number; z: number };
      damageOverride?: number;
    }> = [];
    ctx.spawnProjectile = vi.fn((p) => {
      spawnedProjectiles.push(p);
      return null;
    });

    const target = ctx.spawnNpc({
      archetypeId: 'npc_peasant_militia',
      x: targetX,
      y: 0.5,
      z: targetZ,
      sectorIndex: 0,
    })!;

    for (const structId of ['wood_tower', 'coastal_watchtower', 'arcane_watchtower'] as const) {
      spawnedProjectiles.length = 0;
      events.length = 0;

      const tower = ctx.spawnStructure({
        structureId: structId,
        x: towerX,
        z: towerZ,
        ownerSessionId: 'p1',
        sectorIndex: 0,
      })!;
      mode.onStructuresPurchased(ctx, 'p1', [tower]);

      // Step past initial cooldown (0.25s) + release offset (0.45s) so projectile fires
      mode.step(ctx, 0.3, 1000);
      mode.step(ctx, 0.3, 1300);
      mode.step(ctx, 0.3, 1600);

      expect(spawnedProjectiles.length).toBeGreaterThanOrEqual(1);
      const shot = spawnedProjectiles[0];

      // Projectile must spawn outside the tower's own 3x3 AABB
      const snap = {
        id: tower.id,
        structureId: tower.structureId,
        x: tower.x,
        y: 0,
        z: tower.z,
        rotationY: tower.rotationY,
        ownerSessionId: tower.ownerSessionId,
        createdAt: 0,
      };
      const boxes = buildStructureColliders([snap]);
      expect(boxes.length).toBeGreaterThan(0);

      const projDef = getProjectileDefinition(shot.definitionId)!;
      const proj = createProjectileState({
        id: `p_${structId}`,
        ownerId: shot.ownerId,
        definition: projDef,
        origin: shot.origin,
        direction: shot.direction,
        createdAtMs: 1000,
        overrides:
          shot.damageOverride !== undefined
            ? { baseDamage: shot.damageOverride }
            : undefined,
      });
      const targets = [
        {
          id: target.id,
          kind: 'npc' as const,
          x: target.x,
          y: target.y,
          z: target.z,
          radius: 0.55,
          height: 1.8,
          alive: true,
        },
      ];
      let active = [proj];
      let hitDamage = 0;
      for (let i = 0; i < 40 && active.length > 0; i += 1) {
        const res = stepProjectileSimulation(active, [snap], targets, 0.03, [], boxes);
        if (res.targetImpacts.length > 0) {
          hitDamage += res.targetImpacts[0].damage;
          break;
        }
        active = res.active;
      }
      expect(hitDamage).toBeGreaterThan(0);

      if (structId !== 'wood_tower') {
        const atkEvt = events.find((e) => e.event === SERVER_EVENTS.STRUCTURE_ATTACK);
        expect(atkEvt).toBeDefined();
        const payload = atkEvt!.payload as Record<string, unknown>;
        expect(payload.fireVfxId).toBe(
          structId === 'coastal_watchtower' ? 'ballista_shot' : 'arcane_tower_shot'
        );
        expect(typeof payload.muzzleX).toBe('number');
        expect(typeof payload.targetZ).toBe('number');
        const expectedY = structId === 'coastal_watchtower' ? 3.81 : 5.75;
        const expectedR = structId === 'coastal_watchtower' ? 0.92 : 0.55;
        expect(payload.muzzleHeightMeters).toBeCloseTo(expectedY, 2);
        const mx = (payload.muzzleX as number) - tower.x;
        const mz = (payload.muzzleZ as number) - tower.z;
        expect(Math.hypot(mx, mz)).toBeCloseTo(expectedR, 2);
      }

      mode.onStructureRemoved(ctx, tower);
      state.structures.delete(tower.id);
    }

    // Hard sector clamping keeps player strictly inside their lane
    const player = state.players.get('p1')!;
    player.x = sec0.playableBounds.maxX + 25;
    player.z = sec0.playableBounds.maxZ + 25;
    mode.step(ctx, 0.05, 2000);
    expect(player.x).toBeLessThanOrEqual(sec0.playableBounds.maxX);
    expect(player.z).toBeLessThanOrEqual(sec0.playableBounds.maxZ);
  });

  it('limits hostile player aggro radius to ~1-3 tiles so NPCs stay focused on the lane maze', () => {
    const mode = new TowerDefenseMode();
    const { state, ctx, events } = createTdContext();
    const p1 = makePlayer('p1', 'Athena', 0);
    p1.x = 0;
    p1.z = -24;
    state.players.set('p1', p1);
    state.hostSessionId = 'p1';
    mode.onMatchStart(ctx);
    mode.onEarlyStartWave(ctx, 'p1');

    const melee = ctx.spawnNpc({
      archetypeId: 'npc_footman',
      x: 0,
      y: 0.5,
      z: -29, // 5m away -> must NOT aggro player
      sectorIndex: 0,
    })!;
    const ranged = ctx.spawnNpc({
      archetypeId: 'npc_crossbowman',
      x: 2,
      y: 0.5,
      z: -29, // >5m away -> must NOT aggro player
      sectorIndex: 0,
    })!;
    // Register NPCs inside mode runtime by spawning through wave/internal helper?
    // Directly step after forcing wave spawns via queue is not exposed; simulate close-range check via step once registered.
    mode.step(ctx, 1.0, 1000);
    const waveNpc = Array.from(state.npcs.values()).find((n) => n.role === 'attacker' && n.id !== melee.id && n.id !== ranged.id);
    expect(waveNpc).toBeDefined();

    // Place player 5m away from waveNpc -> no NPC_ATTACK event targeting player
    events.length = 0;
    p1.x = waveNpc!.x;
    p1.z = waveNpc!.z + 5.0;
    mode.step(ctx, 0.2, 1200);
    mode.step(ctx, 0.2, 1400);
    const aggroFar = events.find(
      (e) =>
        e.event === SERVER_EVENTS.NPC_ATTACK &&
        (e.payload as { targetId?: string }).targetId === 'p1'
    );
    expect(aggroFar).toBeUndefined();

    // Move player within 1.2m of waveNpc -> should aggro player
    events.length = 0;
    p1.x = waveNpc!.x;
    p1.z = waveNpc!.z + 1.2;
    mode.step(ctx, 0.2, 1600);
    mode.step(ctx, 0.2, 1800);
    const aggroClose = events.find(
      (e) =>
        e.event === SERVER_EVENTS.NPC_ATTACK &&
        (e.payload as { targetId?: string }).targetId === 'p1'
    );
    expect(aggroClose).toBeDefined();
  });
});
