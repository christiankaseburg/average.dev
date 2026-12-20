import { describe, expect, it } from 'vitest';
import {
  doesSegmentHitStructures,
  doesStructureOverlapAnyCircle,
  resolveCircleVsStructures,
  worldToLocalXZ,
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

  it('blocks projectile segments on stone_pillar but allows arrows past wood_fence', () => {
    const pillar = makeStructure('p-1', 'stone_pillar', 5, 0, 0);
    const fence = makeStructure('f-1', 'wood_fence', 5, 0, 0);

    // Arrow at y = 1.35 hits pillar (height 2.2)
    expect(doesSegmentHitStructures(0, 0, 10, 0, 1.35, [pillar])).toBe(true);
    // Arrow above pillar height misses
    expect(doesSegmentHitStructures(0, 0, 10, 0, 3.0, [pillar])).toBe(false);
    // Arrow misses pillar laterally
    expect(doesSegmentHitStructures(0, 2, 10, 2, 1.35, [pillar])).toBe(false);
    // Wood fence has blocksProjectiles: false
    expect(doesSegmentHitStructures(0, 0, 10, 0, 1.0, [fence])).toBe(false);
  });
});
