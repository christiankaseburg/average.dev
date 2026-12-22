import { describe, expect, it } from 'vitest';
import { getBuildableDefinition } from './buildableRegistry';
import {
  computeBuilderPlacement,
  getWorldConnectors,
} from './buildableSnap';
import type { PlacedStructureSnapshot } from './types';

function makePlacedFence(
  id: string,
  x: number,
  z: number,
  rotationY = 0
): PlacedStructureSnapshot {
  return {
    id,
    buildableId: 'wood_fence',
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

describe('buildableSnap', () => {
  const fenceDef = getBuildableDefinition('wood_fence');
  const towerDef = getBuildableDefinition('ballista_tower');
  if (!fenceDef || !towerDef) {
    throw new Error('Missing expected buildable definitions for tests');
  }

  it('snaps a new fence straight onto an existing fence endpoint at 0 degrees', () => {
    const existing = [makePlacedFence('f-1', 0, 0, 0)];
    // Parent endpoints are at (-1, 0) and (+1, 0). Hover cursor at (2.1, 0.1) near (+1, 0).
    const result = computeBuilderPlacement(fenceDef, 2.1, 0.1, 0, existing, 60, {
      gridSize: 2,
      chainSnapEnabled: true,
    });

    expect(result.snapKind).toBe('chain');
    expect(result.isValid).toBe(true);
    expect(result.x).toBeCloseTo(2, 3);
    expect(result.z).toBeCloseTo(0, 3);
    expect(result.rotationY).toBeCloseTo(0, 3);
    expect(result.snappedPoints).toEqual([{ x: 1, z: 0 }]);

    const newConnectors = getWorldConnectors(fenceDef, result.x, result.z, result.rotationY);
    expect(newConnectors[0].x).toBeCloseTo(1, 3);
    expect(newConnectors[0].z).toBeCloseTo(0, 3);
  });

  it('snaps a new fence at a 90-degree corner onto an existing fence endpoint', () => {
    const existing = [makePlacedFence('f-1', 0, 0, 0)];
    // Cursor pulls outward in +Z from the (+1, 0) endpoint.
    const result = computeBuilderPlacement(fenceDef, 1.05, 1.1, 0, existing, 60, {
      gridSize: 2,
      chainSnapEnabled: true,
    });

    expect(result.snapKind).toBe('chain');
    expect(result.isValid).toBe(true);
    expect(result.x).toBeCloseTo(1, 3);
    expect(result.z).toBeCloseTo(1, 3);
    expect(result.rotationY).toBeCloseTo(-Math.PI / 2, 3);

    const newConnectors = getWorldConnectors(fenceDef, result.x, result.z, result.rotationY);
    expect(newConnectors[0].x).toBeCloseTo(1, 3);
    expect(newConnectors[0].z).toBeCloseTo(0, 3);
    expect(newConnectors[1].x).toBeCloseTo(1, 3);
    expect(newConnectors[1].z).toBeCloseTo(2, 3);
  });

  it('snaps at 45-degree chamfer angles and detects loop closure', () => {
    const existing = [
      makePlacedFence('f-1', 0, 0, 0), // ends at (-1,0) and (1,0)
      makePlacedFence('f-2', 4, 0, 0), // ends at (3,0) and (5,0)
    ];
    // Connect (1,0) -> (3,0) straight across
    const gapClose = computeBuilderPlacement(fenceDef, 1.9, 0.05, 0, existing, 60, {
      gridSize: null,
      chainSnapEnabled: true,
    });
    expect(gapClose.snapKind).toBe('chain');
    expect(gapClose.isValid).toBe(true);
    expect(gapClose.x).toBeCloseTo(2, 3);
    expect(gapClose.snappedPoints).toHaveLength(2);

    // 45-degree diagonal off (-1, 0) toward (-1.7, -0.7)
    const diagonal = computeBuilderPlacement(fenceDef, -1.7, -0.7, 0, existing, 60, {
      gridSize: null,
      chainSnapEnabled: true,
    });
    expect(diagonal.snapKind).toBe('chain');
    expect(diagonal.isValid).toBe(true);
    const connectors = getWorldConnectors(fenceDef, diagonal.x, diagonal.z, diagonal.rotationY);
    expect(connectors[0].x).toBeCloseTo(-1, 2);
    expect(connectors[0].z).toBeCloseTo(0, 2);
  });

  it('rejects folding a snapped fence 180 degrees directly on top of its parent', () => {
    const existing = [makePlacedFence('f-1', 0, 0, 0)];
    // Cursor sits near (+1, 0) but pulls back toward (0, 0)
    const backtrack = computeBuilderPlacement(fenceDef, 0.1, 0, 0, existing, 60, {
      gridSize: null,
      chainSnapEnabled: true,
    });

    expect(backtrack.snapKind).toBe('chain');
    expect(backtrack.isValid).toBe(false);
  });

  it('supports grid snap, free placement, arena clamping, and tower overlap detection', () => {
    const existing: PlacedStructureSnapshot[] = [
      {
        id: 't-1',
        buildableId: 'ballista_tower',
        x: 4,
        y: 0,
        z: 4,
        rotationY: 0,
        ownerSessionId: 'p-1',
        createdAt: 1000,
        health: 400,
        maxHealth: 400,
      },
    ];

    const gridResult = computeBuilderPlacement(towerDef, 1.3, 2.7, 0, existing, 60, {
      gridSize: 2,
      chainSnapEnabled: true,
    });
    expect(gridResult.snapKind).toBe('grid');
    expect(gridResult.x).toBe(2);
    expect(gridResult.z).toBe(2);
    expect(gridResult.isValid).toBe(false); // overlaps tower at (4,4) with 2.6x2.3 footprint

    const clearGridResult = computeBuilderPlacement(towerDef, -2.3, 2.1, 0, existing, 60, {
      gridSize: 2,
      chainSnapEnabled: true,
    });
    expect(clearGridResult.snapKind).toBe('grid');
    expect(clearGridResult.x).toBe(-2);
    expect(clearGridResult.z).toBe(2);
    expect(clearGridResult.isValid).toBe(true);

    const overlapResult = computeBuilderPlacement(towerDef, 4.1, 4.1, 0, existing, 60, {
      gridSize: null,
      chainSnapEnabled: false,
    });
    expect(overlapResult.snapKind).toBe('free');
    expect(overlapResult.isValid).toBe(false);

    const clamped = computeBuilderPlacement(towerDef, 100, -100, 0, existing, 20, {
      gridSize: null,
      chainSnapEnabled: false,
    });
    expect(clamped.x).toBeCloseTo(8.7, 3);
    expect(clamped.z).toBeCloseTo(-8.85, 3);
  });

  it('rejects placement when overlapping a blocking actor circle', () => {
    const blocked = computeBuilderPlacement(fenceDef, 0, 0, 0, [], 60, {
      gridSize: null,
      chainSnapEnabled: false,
      blockingCircles: [{ x: 0, z: 0.3, radius: 0.5 }],
    });
    expect(blocked.isValid).toBe(false);

    const clear = computeBuilderPlacement(fenceDef, 0, 0, 0, [], 60, {
      gridSize: null,
      chainSnapEnabled: false,
      blockingCircles: [{ x: 0, z: 2.0, radius: 0.5 }],
    });
    expect(clear.isValid).toBe(true);
  });
});
