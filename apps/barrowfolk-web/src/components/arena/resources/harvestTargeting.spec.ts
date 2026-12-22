import { describe, expect, it } from 'vitest';
import {
  SURVIVAL_MAP_CONSTANTS,
  ZOMBIE_DEFENSE_CONSTANTS,
  createDefaultLoadout,
  createEmptyResources,
  type NpcSnapshot,
  type PlayerSnapshot,
  type ResourceNodeSnapshot,
} from '@average.dev/barrowfolk-shared';
import {
  computeHarvestApproachPoint,
  findAttackHarvestTarget,
  findClickedResourceNode,
} from './harvestTargeting';

function makeNode(overrides: Partial<ResourceNodeSnapshot> = {}): ResourceNodeSnapshot {
  return {
    id: 'tree-1',
    resourceType: 'wood',
    label: 'Timber Tree',
    x: 4,
    z: 0,
    remaining: 6,
    maxAmount: 6,
    ...overrides,
  };
}

function makePlayer(overrides: Partial<PlayerSnapshot> = {}): PlayerSnapshot {
  return {
    sessionId: 'p-1',
    name: 'Alden',
    x: 2,
    y: 0,
    z: 0,
    rotationY: 0,
    health: 100,
    maxHealth: 100,
    isAlive: true,
    weapon: 'hatchet',
    action: 'idle',
    attackSeq: 0,
    isHost: true,
    isReady: true,
    assetsLoaded: true,
    kills: 0,
    equipment: createDefaultLoadout(),
    inventory: [],
    resources: createEmptyResources(),
    ...overrides,
  };
}

function makeNpc(overrides: Partial<NpcSnapshot> = {}): NpcSnapshot {
  return {
    id: 'npc-1',
    npcType: 'harpy_creep',
    label: 'Harpy',
    x: 3,
    y: 0,
    z: 0,
    rotationY: 0,
    health: 50,
    maxHealth: 50,
    isAlive: true,
    action: 'idle',
    attackSeq: 0,
    targetKind: 'none',
    ...overrides,
  };
}

describe('harvestTargeting', () => {
  it('picks the closest live clicked resource node and ignores depleted nodes', () => {
    const depleted = makeNode({ id: 'dead-tree', x: 4, z: 0, remaining: 0 });
    const closer = makeNode({ id: 'live-1', x: 4.5, z: 0, remaining: 3 });
    const farther = makeNode({ id: 'live-2', x: 5.1, z: 0.4, remaining: 6 });

    expect(findClickedResourceNode(4.1, 0, [depleted, closer, farther])).toEqual(closer);
    expect(findClickedResourceNode(10, 10, [depleted, closer, farther])).toBeNull();
  });

  it('computes approach points outside node colliders and well inside harvest range', () => {
    const tree = makeNode({ resourceType: 'wood', x: 10, z: 10 });
    const boulder = makeNode({ id: 'rock-1', resourceType: 'stone', x: -5, z: 2 });

    const treeApproach = computeHarvestApproachPoint(2, 10, tree);
    const treeDist = Math.hypot(treeApproach.x - tree.x, treeApproach.z - tree.z);
    expect(treeDist).toBeGreaterThan(SURVIVAL_MAP_CONSTANTS.WOOD_COLLIDER_RADIUS);
    expect(treeDist).toBeLessThan(ZOMBIE_DEFENSE_CONSTANTS.HARVEST_RANGE);
    expect(treeApproach.x).toBeLessThan(tree.x);

    const boulderApproach = computeHarvestApproachPoint(-5, -6, boulder);
    const boulderDist = Math.hypot(boulderApproach.x - boulder.x, boulderApproach.z - boulder.z);
    expect(boulderDist).toBeGreaterThan(SURVIVAL_MAP_CONSTANTS.STONE_COLLIDER_RADIUS);
    expect(boulderDist).toBeLessThan(ZOMBIE_DEFENSE_CONSTANTS.HARVEST_RANGE);
  });

  it('resolves attack-to-harvest targets while prioritizing combat and OTS aim alignment', () => {
    const treeEast = makeNode({ id: 'tree-e', x: 4, z: 0 });
    const player = makePlayer({ x: 2, z: 0, weapon: 'hatchet' });

    // Aiming east (+X => yaw = PI/2) toward tree returns it in OTS.
    expect(
      findAttackHarvestTarget({
        localPlayer: player,
        resourceNodes: [treeEast],
        npcs: [],
        players: [player],
        allowFriendlyFire: false,
        aimYaw: Math.PI / 2,
        requireAimAlignment: true,
      })
    ).toEqual(treeEast);

    // Aiming west (-X => yaw = -PI/2) away from tree returns null in OTS.
    expect(
      findAttackHarvestTarget({
        localPlayer: player,
        resourceNodes: [treeEast],
        npcs: [],
        players: [player],
        allowFriendlyFire: false,
        aimYaw: -Math.PI / 2,
        requireAimAlignment: true,
      })
    ).toBeNull();

    // Bow never auto-harvests.
    expect(
      findAttackHarvestTarget({
        localPlayer: makePlayer({ weapon: 'bow', x: 2, z: 0 }),
        resourceNodes: [treeEast],
        npcs: [],
        players: [player],
        allowFriendlyFire: false,
        aimYaw: Math.PI / 2,
        requireAimAlignment: false,
      })
    ).toBeNull();

    // Alive NPC in melee range takes priority over harvesting.
    expect(
      findAttackHarvestTarget({
        localPlayer: player,
        resourceNodes: [treeEast],
        npcs: [makeNpc({ x: 3.2, z: 0 })],
        players: [player],
        allowFriendlyFire: false,
        aimYaw: Math.PI / 2,
        requireAimAlignment: true,
      })
    ).toBeNull();

    // Alive enemy player takes priority when friendly fire is enabled.
    const enemy = makePlayer({ sessionId: 'p-2', x: 3.5, z: 0 });
    expect(
      findAttackHarvestTarget({
        localPlayer: player,
        resourceNodes: [treeEast],
        npcs: [],
        players: [player, enemy],
        allowFriendlyFire: true,
        aimYaw: Math.PI / 2,
        requireAimAlignment: true,
      })
    ).toBeNull();
  });
});
