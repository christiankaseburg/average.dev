import { describe, expect, it } from 'vitest';
import {
  distancePointToStructureEdge,
  doesSegmentHitObstacles,
  doesSegmentHitStructures,
  doesStructureOverlapAnyCircle,
  findFirstBlockingStructureOnSegment,
  resolveCircleVsObstacles,
  resolveCircleVsStructures,
  worldToLocalXZ,
  type ObstacleCircle,
} from './buildableCollision';
import { getBuildableDefinition } from './buildableRegistry';
import { rotateLocalXZ } from './buildableSnap';
import type { PlacedStructureSnapshot } from './types';

function makeStructure(
  id: string,
  buildableId: string,
  x: number,
  z: number,
  rotationY = 0
): PlacedStructureSnapshot {
  return {
    id,
    buildableId,
    x,
    y: 0,
    z,
    rotationY,
    ownerSessionId: 'p-1',
    createdAt: 1000,
    health: 120,
    maxHealth: 120,
  };
}

describe('buildableCollision', () => {
  it('worldToLocalXZ is the exact inverse of rotateLocalXZ', () => {
    const rot = (37 * Math.PI) / 180;
    const local = { x: 1.4, z: -0.7 };
    const worldOffset = rotateLocalXZ(local.x, local.z, rot);
    const roundTrip = worldToLocalXZ(
      3 + worldOffset.x,
      -2 + worldOffset.z,
      3,
      -2,
      rot
    );
    expect(roundTrip.x).toBeCloseTo(local.x, 6);
    expect(roundTrip.z).toBeCloseTo(local.z, 6);
  });

  it('prevents a player circle from passing through 0°, 90°, and 45° fences', () => {
    const radius = 0.5;
    // 0° fence along X at z = 0, depth = 0.35 -> halfD = 0.175 -> player center must stay >= 0.675
    const fence0 = makeStructure('f-0', 'wood_fence', 0, 0, 0);
    const pushed0 = resolveCircleVsStructures(0, 0.2, radius, [fence0]);
    expect(pushed0.z).toBeCloseTo(0.675, 3);
    expect(pushed0.x).toBeCloseTo(0, 3);

    // 90° fence along Z at x = 0, depth = 0.35 -> player center must stay >= 0.675
    const fence90 = makeStructure('f-90', 'wood_fence', 0, 0, Math.PI / 2);
    const pushed90 = resolveCircleVsStructures(0.25, 0, radius, [fence90]);
    expect(pushed90.x).toBeCloseTo(0.675, 3);
    expect(pushed90.z).toBeCloseTo(0, 3);

    // 45° rotated fence centered at origin
    const rot45 = Math.PI / 4;
    const fence45 = makeStructure('f-45', 'wood_fence', 0, 0, rot45);
    const probeWorld = rotateLocalXZ(0, 0.2, rot45);
    const pushed45 = resolveCircleVsStructures(probeWorld.x, probeWorld.z, radius, [fence45]);
    const localAfter = worldToLocalXZ(pushed45.x, pushed45.z, 0, 0, rot45);
    expect(localAfter.z).toBeCloseTo(0.675, 3);
  });

  it('pushes out cleanly when starting directly inside a structure center', () => {
    const fence = makeStructure('f-1', 'wood_fence', 0, 0, 0);
    const pushed = resolveCircleVsStructures(0, 0, 0.5, [fence]);
    expect(Math.abs(pushed.z)).toBeCloseTo(0.675, 3);
  });

  it('stops cleanly inside a 90-degree L-corner of two snapped fences', () => {
    const f1 = makeStructure('f-1', 'wood_fence', 0, 0, 0); // ends at (-1,0) and (1,0)
    const f2 = makeStructure('f-2', 'wood_fence', 1, 1, -Math.PI / 2); // ends at (1,0) and (1,2)

    const resolved = resolveCircleVsStructures(0.6, 0.6, 0.5, [f1, f2]);
    expect(resolved.x).toBeLessThanOrEqual(1 - 0.175 - 0.5 + 1e-3);
    expect(resolved.z).toBeGreaterThanOrEqual(0.175 + 0.5 - 1e-3);
  });

  it('respects blocksMovement: false for passable definitions', () => {
    const fence = makeStructure('f-1', 'wood_fence', 0, 0, 0);
    const fenceDef = getBuildableDefinition('wood_fence');
    expect(fenceDef).toBeDefined();
    if (!fenceDef) return;
    const passableDef = {
      ...fenceDef,
      collision: { blocksMovement: false, blocksProjectiles: false },
    };

    expect(
      doesStructureOverlapAnyCircle(passableDef, 0, 0, 0, [{ x: 0, z: 0, radius: 0.5 }])
    ).toBe(false);
    expect(
      doesStructureOverlapAnyCircle(fenceDef, 0, 0, 0, [{ x: 0, z: 0.4, radius: 0.5 }])
    ).toBe(true);
    expect(fence.buildableId).toBe('wood_fence');
  });

  it('blocks projectile segments on limestone_wall but allows arrows past wood_fence', () => {
    const wall = makeStructure('w-1', 'limestone_wall', 5, 0, 0);
    const fence = makeStructure('f-1', 'wood_fence', 5, 0, 0);

    // Arrow at y = 1.35 hits limestone wall (height 2.0)
    expect(doesSegmentHitStructures(0, 0, 10, 0, 1.35, [wall])).toBe(true);
    // Arrow above limestone wall height misses
    expect(doesSegmentHitStructures(0, 0, 10, 0, 3.0, [wall])).toBe(false);
    // Arrow misses limestone wall laterally
    expect(doesSegmentHitStructures(0, 2, 10, 2, 1.35, [wall])).toBe(false);
    // Wood fence has blocksProjectiles: false
    expect(doesSegmentHitStructures(0, 0, 10, 0, 1.0, [fence])).toBe(false);
  });

  it('detects movement-blocking fences for NPC pathing and measures edge distance', () => {
    const nearFence = makeStructure('f-near', 'wood_fence', 0, 2, 0);
    const farFence = makeStructure('f-far', 'wood_fence', 0, 5, 0);

    const hit = findFirstBlockingStructureOnSegment(0, 0, 0, 8, [farFence, nearFence]);
    expect(hit?.id).toBe('f-near');

    const miss = findFirstBlockingStructureOnSegment(5, 0, 5, 8, [farFence, nearFence]);
    expect(miss).toBeNull();

    // wood_fence depth is 0.35 (halfD = 0.175), so z = 1.0 is 0.825m from z = 2.0 edge.
    expect(distancePointToStructureEdge(0, 1, nearFence)).toBeCloseTo(0.825, 3);
    expect(distancePointToStructureEdge(0, 2, nearFence)).toBe(0);
  });

  it('resolves circular obstacle collisions and height-aware projectile occlusion', () => {
    const liveTree: ObstacleCircle = {
      x: 5,
      z: 0,
      radius: 0.55,
      height: 4.2,
      blocksMovement: true,
      blocksProjectiles: true,
    };
    const stump: ObstacleCircle = {
      x: 5,
      z: 0,
      radius: 0.55,
      height: 0.6,
      blocksMovement: true,
      blocksProjectiles: false,
    };

    const pushed = resolveCircleVsObstacles(4.7, 0, 0.5, [liveTree]);
    expect(pushed.x).toBeCloseTo(3.95, 3);
    expect(pushed.z).toBeCloseTo(0, 3);

    const exactCenter = resolveCircleVsObstacles(5, 0, 0.5, [liveTree]);
    expect(exactCenter.x).toBeCloseTo(6.05, 3);

    expect(doesSegmentHitObstacles(0, 0, 10, 0, 1.35, [liveTree])).toBe(true);
    expect(doesSegmentHitObstacles(0, 0, 10, 0, 5.0, [liveTree])).toBe(false);
    expect(doesSegmentHitObstacles(0, 2, 10, 2, 1.35, [liveTree])).toBe(false);
    expect(doesSegmentHitObstacles(0, 0, 10, 0, 1.35, [stump])).toBe(false);
  });
});
