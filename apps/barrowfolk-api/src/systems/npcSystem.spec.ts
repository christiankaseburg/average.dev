import { describe, expect, it } from 'vitest';
import {
  createDefaultLoadout,
  type PlacedStructureSnapshot,
} from '@average.dev/barrowfolk-shared';
import type { CombatPlayer } from './combatSystem';
import { getWaveConfig, spawnWaveNpcs, stepNpcs } from './npcSystem';

function makePlayer(x: number, z: number): CombatPlayer {
  return {
    sessionId: 'p-1',
    name: 'Alden',
    x,
    z,
    rotationY: 0,
    health: 100,
    isAlive: true,
    kills: 0,
    weapon: 'sword',
    action: 'idle',
    equipment: createDefaultLoadout(),
  };
}

describe('npcSystem', () => {
  it('scales zombie wave difficulty across days and player counts', () => {
    const day1 = getWaveConfig(1, 1);
    const day3 = getWaveConfig(3, 2);

    expect(day1.zombieCount).toBe(4);
    expect(day1.bruteRatio).toBe(0);
    expect(day3.zombieCount).toBeGreaterThan(day1.zombieCount);
    expect(day3.bruteRatio).toBeGreaterThan(0);
    expect(day3.healthMultiplier).toBeGreaterThan(day1.healthMultiplier);
    expect(day3.damageMultiplier).toBeGreaterThan(day1.damageMultiplier);
  });

  it('spawns harpies and minotaurs around the arena perimeter facing inward', () => {
    let seq = 1;
    const spawned = spawnWaveNpcs(2, 60, 2, () => `npc-${seq++}`);
    expect(spawned.length).toBe(getWaveConfig(2, 2).zombieCount);
    expect(spawned.some((n) => n.npcType === 'minotaur_boss')).toBe(true);
    expect(spawned.some((n) => n.npcType === 'harpy_creep')).toBe(true);
    for (const npc of spawned) {
      expect(Math.hypot(npc.x, npc.z)).toBeGreaterThan(20);
      expect(npc.isAlive).toBe(true);
    }
  });

  it('moves toward player and attacks fences blocking the path until destroyed', () => {
    let seq = 1;
    const [npc] = spawnWaveNpcs(1, 60, 1, () => `npc-${seq++}`);
    npc.x = 0;
    npc.z = 1;
    npc.lastAttackAt = 0;
    npc.damage = 70;

    const player = makePlayer(0, 6);
    const fence: PlacedStructureSnapshot = {
      id: 'fence-1',
      buildableId: 'wood_fence',
      x: 0,
      y: 0,
      z: 2.2,
      rotationY: 0,
      ownerSessionId: 'p-1',
      createdAt: 1000,
      health: 120,
      maxHealth: 120,
    };

    const firstTick = stepNpcs({
      npcs: [npc],
      players: [player],
      structures: [fence],
      dtSeconds: 0.1,
      now: 2000,
      arenaSize: 60,
    });
    expect(npc.targetKind).toBe('structure');
    expect(npc.action).toBe('attacking');
    expect(firstTick.damagedStructures).toEqual([{ id: 'fence-1', health: 50 }]);
    expect(player.health).toBe(100);

    fence.health = 50;
    const secondTick = stepNpcs({
      npcs: [npc],
      players: [player],
      structures: [fence],
      dtSeconds: 0.1,
      now: 3500,
      arenaSize: 60,
    });
    expect(secondTick.destroyedStructureIds).toEqual(['fence-1']);
  });

  it('pushes moving NPCs outside solid circular resource obstacles', () => {
    let seq = 1;
    const [npc] = spawnWaveNpcs(1, 80, 1, () => `npc-${seq++}`);
    npc.x = 0;
    npc.z = 0;
    const player = makePlayer(0, 10);
    const boulder = {
      x: 0,
      z: 1.0,
      radius: 0.9,
      height: 1.45,
      blocksMovement: true,
      blocksProjectiles: true,
    };

    stepNpcs({
      npcs: [npc],
      players: [player],
      structures: [],
      obstacles: [boulder],
      dtSeconds: 0.25,
      now: 2000,
      arenaSize: 80,
    });

    expect(Math.hypot(npc.x - boulder.x, npc.z - boulder.z)).toBeGreaterThanOrEqual(
      npc.radius + boulder.radius - 0.01
    );
  });
});
