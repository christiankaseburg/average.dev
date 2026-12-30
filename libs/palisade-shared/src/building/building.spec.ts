import { describe, expect, it } from 'vitest';
import { WORLD_GRID_CONFIG } from '../world';
import {
  applyValidatedPlacements,
  computeOccupiedCellRange,
  computeWallLinePlacements,
  evaluateSinglePlacement,
  getEffectiveGridFootprint,
  hasStructureOverlap,
  isPlacementWithinMap,
  sanitizePlaceStructuresPayload,
  sanitizeRemoveStructurePayload,
  snapRotation90,
  snapWorldToGrid,
} from './building';
import {
  CORE_STRUCTURES,
  PLAYGROUND_STRUCTURES,
  getCoreStructureDefinition,
  getStructureDefinition,
  isCoreStructureId,
  isValidStructureId,
} from './structureSpec';
import type { StructureDefinition } from './types';

describe('structureSpec and building math', () => {
  const wall = getStructureDefinition('wall')!;
  const woodWall = getStructureDefinition('wood_wall')!;
  const woodTower = getStructureDefinition('wood_tower')!;
  const even2x2: StructureDefinition = {
    id: 'test_even_2x2',
    name: 'Test Even 2x2',
    category: 'test',
    description: '2×2 fixture for even intersection-snapping tests.',
    gridFootprint: { widthCells: 2, depthCells: 2 },
    dimensions: { width: 2.0, height: 2.4, depth: 2.0 },
    placementMode: 'single',
    primitive: { kind: 'tower_block', primaryColor: '#7a5c3e', accentColor: '#4f3a26' },
  };
  const rect2x1: StructureDefinition = {
    id: 'test_rect_2x1',
    name: 'Test Rect',
    category: 'test',
    description: '2×1 fixture for mixed even/odd footprint snapping tests.',
    gridFootprint: { widthCells: 2, depthCells: 1 },
    dimensions: { width: 2.0, height: 1.8, depth: 0.55 },
    placementMode: 'single',
    primitive: { kind: 'tower_block', primaryColor: '#7a5c3e', accentColor: '#4f3a26' },
  };
  const resolveWithFixtures = (id: string) =>
    id === rect2x1.id
      ? rect2x1
      : id === even2x2.id
        ? even2x2
        : getStructureDefinition(id);

  it('exposes core and playground catalogs with lookup helpers', () => {
    const expectedIds = [
      'wall',
      'wood_wall',
      'wood_tower',
      'wood_gate',
      'maritime_wall',
      'coastal_watchtower',
      'citadel_gate',
      'enchanted_wall',
      'arcane_watchtower',
      'arcane_gate',
      'medieval_keep',
      'td_sector_citadel',
    ];
    expect(CORE_STRUCTURES.map((s) => s.id)).toEqual(expectedIds);
    expect(PLAYGROUND_STRUCTURES.map((s) => s.id)).toEqual(expectedIds);
    expect(isValidStructureId('wall')).toBe(true);
    expect(isValidStructureId('wood_wall')).toBe(true);
    expect(isValidStructureId('wood_gate')).toBe(true);
    expect(isValidStructureId('wood_tower')).toBe(true);
    expect(isValidStructureId('maritime_wall')).toBe(true);
    expect(isValidStructureId('coastal_watchtower')).toBe(true);
    expect(isValidStructureId('citadel_gate')).toBe(true);
    expect(isValidStructureId('enchanted_wall')).toBe(true);
    expect(isValidStructureId('arcane_watchtower')).toBe(true);
    expect(isValidStructureId('arcane_gate')).toBe(true);
    expect(isValidStructureId('medieval_keep')).toBe(true);
    expect(isValidStructureId('td_sector_citadel')).toBe(true);
    expect(isValidStructureId('pillar')).toBe(false);
    expect(isValidStructureId('gate_2x1')).toBe(false);
    expect(isValidStructureId('watchtower_2x2')).toBe(false);
    expect(isValidStructureId('tower_invalid')).toBe(false);
    expect(isValidStructureId('toString')).toBe(false);
    expect(getStructureDefinition('toString')).toBeUndefined();
  });

  it('snaps rotation to 90-degree increments and swaps footprint on quarter turns', () => {
    expect(snapRotation90(0.1)).toBeCloseTo(0, 5);
    expect(snapRotation90(Math.PI / 2 - 0.1)).toBeCloseTo(Math.PI / 2, 5);
    expect(snapRotation90(-Math.PI / 2 + 0.1)).toBeCloseTo(-Math.PI / 2, 5);
    expect(snapRotation90(Math.PI * 2)).toBeCloseTo(0, 5);

    expect(getEffectiveGridFootprint(rect2x1, 0)).toEqual({ widthCells: 2, depthCells: 1 });
    expect(getEffectiveGridFootprint(rect2x1, Math.PI / 2)).toEqual({
      widthCells: 1,
      depthCells: 2,
    });
  });

  it('snaps odd footprints to cell centers and even footprints to intersections', () => {
    // 1×1 wall centers at half-integer cell centers
    expect(snapWorldToGrid(wall, 0.2, 1.9, 0, 32)).toEqual({
      x: 0.5,
      z: 1.5,
      rotationY: 0,
    });
    expect(snapWorldToGrid(woodWall, -0.1, -2.9, 0, 32)).toEqual({
      x: -0.5,
      z: -2.5,
      rotationY: 0,
    });

    // Even 2×2 fixture snaps to integer grid intersections
    expect(snapWorldToGrid(even2x2, 0.4, 1.6, 0, 32)).toEqual({
      x: 0,
      z: 2,
      rotationY: 0,
    });

    // Odd 3×3 wood tower snaps to cell centers
    expect(snapWorldToGrid(woodTower, 0.4, 1.6, 0, 32)).toEqual({
      x: 0.5,
      z: 1.5,
      rotationY: 0,
    });

    // 2×1 rect mixes even X and odd Z at 0°, swaps at 90°
    expect(snapWorldToGrid(rect2x1, 0.4, 0.2, 0, 32)).toEqual({
      x: 0,
      z: 0.5,
      rotationY: 0,
    });
    expect(snapWorldToGrid(rect2x1, 0.4, 0.2, Math.PI / 2, 32)).toEqual({
      x: 0.5,
      z: 0,
      rotationY: Math.PI / 2,
    });
  });

  it('clamps placements cleanly inside map boundaries', () => {
    expect(snapWorldToGrid(wall, 50, -50, 0, 32)).toEqual({
      x: 15.5,
      z: -15.5,
      rotationY: 0,
    });
    expect(snapWorldToGrid(woodTower, -50, 50, 0, 32)).toEqual({
      x: -14.5,
      z: 14.5,
      rotationY: 0,
    });
    expect(isPlacementWithinMap(woodTower, 14.5, 14.5, 0, 32)).toBe(true);
    expect(isPlacementWithinMap(woodTower, 15.5, 14.5, 0, 32)).toBe(false);
  });

  it('detects cell overlap accurately including rotated multi-cell structures', () => {
    expect(computeOccupiedCellRange(rect2x1, 0, 0.5, 0)).toEqual({
      minX: -1,
      maxX: 1,
      minZ: 0,
      maxZ: 1,
    });

    const existing = [{ structureId: rect2x1.id, x: 0, z: 0.5, rotationY: 0 }];
    expect(hasStructureOverlap(wall, 0.5, 0.5, 0, existing, resolveWithFixtures)).toBe(true);
    expect(hasStructureOverlap(wall, -0.5, 0.5, 0, existing, resolveWithFixtures)).toBe(true);
    expect(hasStructureOverlap(wall, 1.5, 0.5, 0, existing, resolveWithFixtures)).toBe(false);

    // Adjacent rotated rect shares no cells if positioned cleanly beside it
    expect(
      hasStructureOverlap(rect2x1, 1.5, 1, Math.PI / 2, existing, resolveWithFixtures)
    ).toBe(false);
    // Overlapping rotated rect hits cell (0, 0)
    expect(
      hasStructureOverlap(rect2x1, 0.5, 1, Math.PI / 2, existing, resolveWithFixtures)
    ).toBe(true);

    const invalid = evaluateSinglePlacement(
      woodWall,
      0.2,
      0.3,
      0,
      existing,
      32,
      resolveWithFixtures
    );
    expect(invalid.isValid).toBe(false);
    const valid = evaluateSinglePlacement(
      woodWall,
      2.2,
      0.3,
      0,
      existing,
      32,
      resolveWithFixtures
    );
    expect(valid.isValid).toBe(true);
  });

  it('generates AoE wall line placements for single clicks, straight runs, and L-paths', () => {
    const single = computeWallLinePlacements(
      wall,
      { x: 0.2, z: 0.2 },
      { x: 0.8, z: 0.8 },
      Math.PI / 2,
      [],
      32
    );
    expect(single).toEqual([
      {
        structureId: 'wall',
        x: 0.5,
        z: 0.5,
        rotationY: Math.PI / 2,
        isValid: true,
        status: 'valid',
      },
    ]);

    const straightX = computeWallLinePlacements(
      wall,
      { x: 0.1, z: 0.1 },
      { x: 3.1, z: 0.2 },
      Math.PI / 2,
      [],
      32
    );
    expect(straightX.map((p) => [p.x, p.z, p.rotationY])).toEqual([
      [0.5, 0.5, 0],
      [1.5, 0.5, 0],
      [2.5, 0.5, 0],
      [3.5, 0.5, 0],
    ]);

    // 3×3 wood_tower at (3.5, -0.5) occupies [2, 5) × [-2, 1), blocking (2.5, 0.5) while leaving (2.5, 1.5) clear
    const obstacle = [{ structureId: 'wood_tower', x: 3.5, z: -0.5, rotationY: 0 }];
    const lPath = computeWallLinePlacements(
      wall,
      { x: 0.1, z: 0.1 },
      { x: 2.1, z: 1.1 },
      0,
      obstacle,
      32
    );
    expect(lPath).toEqual([
      {
        structureId: 'wall',
        x: 0.5,
        z: 0.5,
        rotationY: 0,
        isValid: true,
        status: 'valid',
      },
      {
        structureId: 'wall',
        x: 1.5,
        z: 0.5,
        rotationY: 0,
        isValid: true,
        status: 'valid',
      },
      {
        structureId: 'wall',
        x: 2.5,
        z: 0.5,
        rotationY: 0,
        isValid: false,
        status: 'blocked',
      },
      {
        structureId: 'wall',
        x: 2.5,
        z: 1.5,
        rotationY: Math.PI / 2,
        isValid: true,
        status: 'valid',
      },
    ]);

    // Dominant Z drag builds vertical leg first
    const zFirst = computeWallLinePlacements(
      wall,
      { x: 0.1, z: 0.1 },
      { x: 1.1, z: 3.1 },
      0,
      [],
      32
    );
    expect(zFirst.map((p) => [p.x, p.z, p.rotationY])).toEqual([
      [0.5, 0.5, Math.PI / 2],
      [0.5, 1.5, Math.PI / 2],
      [0.5, 2.5, Math.PI / 2],
      [0.5, 3.5, Math.PI / 2],
      [1.5, 3.5, 0],
    ]);
  });

  it('treats existing walls along a drag as existing_anchor and supports rectangular box mode', () => {
    const existing = [
      { structureId: 'wall', x: 0.5, z: 0.5, rotationY: 0 },
      { structureId: 'wood_tower', x: 3.5, z: -0.5, rotationY: 0 },
    ];
    const anchored = computeWallLinePlacements(
      wall,
      { x: 0.2, z: 0.2 },
      { x: 5.2, z: 0.2 },
      0,
      existing,
      32
    );
    expect(anchored.map((p) => [p.x, p.z, p.isValid, p.status])).toEqual([
      [0.5, 0.5, false, 'existing_anchor'],
      [1.5, 0.5, true, 'valid'],
      [2.5, 0.5, false, 'blocked'],
      [3.5, 0.5, false, 'blocked'],
      [4.5, 0.5, false, 'blocked'],
      [5.5, 0.5, true, 'valid'],
    ]);

    // 2×2 box produces 4 unique cells
    const box2x2 = computeWallLinePlacements(
      wall,
      { x: 0.2, z: 0.2 },
      { x: 1.2, z: 1.2 },
      0,
      [],
      32,
      getStructureDefinition,
      'box'
    );
    expect(box2x2).toHaveLength(4);
    expect(new Set(box2x2.map((p) => `${p.x},${p.z}`)).size).toBe(4);

    // 4×3 box produces 10 unique perimeter cells with zero duplicates
    const box4x3 = computeWallLinePlacements(
      wall,
      { x: 0.2, z: 0.2 },
      { x: 3.2, z: 2.2 },
      0,
      [],
      32,
      getStructureDefinition,
      'box'
    );
    expect(box4x3).toHaveLength(10);
    expect(new Set(box4x3.map((p) => `${p.x},${p.z}`)).size).toBe(10);
    expect(box4x3.every((p) => p.isValid && p.status === 'valid')).toBe(true);

    // Degenerate 1D box drag produces a straight line
    const lineDegenerate = computeWallLinePlacements(
      wall,
      { x: 0.2, z: 0.2 },
      { x: 3.2, z: 0.2 },
      0,
      [],
      32,
      getStructureDefinition,
      'box'
    );
    expect(lineDegenerate).toHaveLength(4);

    // Large box clamps cleanly to maxBuildBatchSize
    const hugeBox = computeWallLinePlacements(
      wall,
      { x: -15.5, z: -15.5 },
      { x: 15.5, z: 15.5 },
      0,
      [],
      32,
      getStructureDefinition,
      'box'
    );
    expect(hugeBox).toHaveLength(WORLD_GRID_CONFIG.maxBuildBatchSize);
  });

  it('sanitizes place_structures and remove_structure payloads and clamps batch size', () => {
    const oversized = Array.from({ length: WORLD_GRID_CONFIG.maxBuildBatchSize + 10 }, (_, idx) => ({
      structureId: 'wall',
      x: idx,
      z: 0,
      rotationY: 0,
    }));
    const clamped = sanitizePlaceStructuresPayload({ placements: oversized });
    expect(clamped.placements).toHaveLength(WORLD_GRID_CONFIG.maxBuildBatchSize);

    const mixed = sanitizePlaceStructuresPayload({
      placements: [
        { structureId: ' wall ', x: 1.5, z: 2.5, rotationY: Math.PI * 2 },
        { structureId: '', x: 0, z: 0, rotationY: 0 },
        { structureId: 'wood_wall', x: Number.NaN, z: 0, rotationY: 0 },
        null,
      ],
    });
    expect(mixed.placements).toHaveLength(1);
    expect(mixed.placements[0].structureId).toBe('wall');
    expect(mixed.placements[0].rotationY).toBeCloseTo(0, 5);

    expect(sanitizePlaceStructuresPayload(null)).toEqual({ placements: [] });
    expect(sanitizeRemoveStructurePayload({ structureId: ' struct_1 ' })).toEqual({
      structureId: 'struct_1',
    });
    expect(sanitizeRemoveStructurePayload({ structureId: '   ' })).toBeNull();
    expect(sanitizeRemoveStructurePayload(null)).toBeNull();
  });

  it('scopes core structure registry helpers to multiplayer-allowed structures', () => {
    expect(isCoreStructureId('wall')).toBe(true);
    expect(isCoreStructureId('wood_wall')).toBe(true);
    expect(isCoreStructureId('wood_tower')).toBe(true);
    expect(isCoreStructureId('pillar')).toBe(false);
    expect(isCoreStructureId('gate_2x1')).toBe(false);
    expect(isCoreStructureId('watchtower_2x2')).toBe(false);
    expect(isCoreStructureId('toString')).toBe(false);
    expect(getCoreStructureDefinition('wall')?.id).toBe('wall');
    expect(getCoreStructureDefinition('wood_wall')?.id).toBe('wood_wall');
    expect(getCoreStructureDefinition('wood_tower')?.id).toBe('wood_tower');
    expect(getCoreStructureDefinition('pillar')).toBeUndefined();
    expect(getCoreStructureDefinition('gate_2x1')).toBeUndefined();
    expect(getCoreStructureDefinition('toString')).toBeUndefined();
  });

  it('applies validated placements and reports unknown, disallowed, and overlapping rejections', () => {
    const existing = [{ structureId: 'wall', x: 0.5, z: 0.5, rotationY: 0 }];
    const result = applyValidatedPlacements(
      [
        { structureId: 'wall', x: 0.2, z: 0.2, rotationY: 0 }, // overlaps existing
        { structureId: 'wood_wall', x: 1.2, z: 0.2, rotationY: 0 }, // accepted
        { structureId: 'wall', x: 1.4, z: 0.4, rotationY: 0 }, // overlaps intra-batch wood_wall
        { structureId: 'pillar', x: 3.0, z: 0.5, rotationY: 0 }, // removed structure
        { structureId: 'gate_2x1', x: 3.0, z: 0.5, rotationY: 0 }, // removed structure
        { structureId: 'nonexistent', x: 5.5, z: 0.5, rotationY: 0 }, // unknown
      ],
      existing,
      getCoreStructureDefinition,
      32
    );

    expect(result.accepted).toEqual([
      { structureId: 'wood_wall', x: 1.5, z: 0.5, rotationY: 0 },
    ]);
    expect(result.rejected).toEqual([
      { structureId: 'wall', reason: 'overlap' },
      { structureId: 'wall', reason: 'overlap' },
      { structureId: 'pillar', reason: 'unknown_structure' },
      { structureId: 'gate_2x1', reason: 'unknown_structure' },
      { structureId: 'nonexistent', reason: 'unknown_structure' },
    ]);
  });

  it('blocks player placements overlapping a non-buildable 3x3 medieval_keep while allowing flush neighbors', () => {
    const existing = [{ structureId: 'medieval_keep', x: 0.5, z: 0.5, rotationY: 0 }];
    const playerBuildableResolver = (id: string) => {
      const def = getCoreStructureDefinition(id);
      return def && def.buildableByPlayer !== false ? def : undefined;
    };

    const result = applyValidatedPlacements(
      [
        { structureId: 'medieval_keep', x: 10.5, z: 10.5, rotationY: 0 }, // disallowed
        { structureId: 'wood_wall', x: 0.5, z: 0.5, rotationY: 0 }, // center cell of keep
        { structureId: 'wood_wall', x: 1.5, z: 1.5, rotationY: 0 }, // south-east corner cell
        { structureId: 'wood_tower', x: 2.5, z: 0.5, rotationY: 0 }, // 3x3 touches x=1.5 inside keep
        { structureId: 'wood_wall', x: 2.5, z: 0.5, rotationY: 0 }, // flush east outside [-1, 2)
        { structureId: 'wood_wall', x: -1.5, z: 0.5, rotationY: 0 }, // flush west outside [-1, 2)
      ],
      existing,
      playerBuildableResolver,
      80,
      [],
      getCoreStructureDefinition
    );

    expect(result.accepted).toEqual([
      { structureId: 'wood_wall', x: 2.5, z: 0.5, rotationY: 0 },
      { structureId: 'wood_wall', x: -1.5, z: 0.5, rotationY: 0 },
    ]);
    expect(result.rejected).toEqual([
      { structureId: 'medieval_keep', reason: 'unknown_structure' },
      { structureId: 'wood_wall', reason: 'overlap' },
      { structureId: 'wood_wall', reason: 'overlap' },
      { structureId: 'wood_tower', reason: 'overlap' },
    ]);
  });

  it('rejects placements overlapping indexed blockedRanges in both wall drags and batch validation', () => {
    const blockedRanges = [{ minX: 2, maxX: 4, minZ: 0, maxZ: 1 }];
    const drag = computeWallLinePlacements(
      wall,
      { x: 0.5, z: 0.5 },
      { x: 4.5, z: 0.5 },
      0,
      [],
      32,
      getStructureDefinition,
      'line',
      blockedRanges
    );
    expect(drag.map((p) => p.status)).toEqual([
      'valid',
      'valid',
      'blocked',
      'blocked',
      'valid',
    ]);

    const batch = applyValidatedPlacements(
      [
        { structureId: 'wood_wall', x: 1.5, z: 0.5, rotationY: 0 },
        { structureId: 'wood_wall', x: 2.5, z: 0.5, rotationY: 0 },
        { structureId: 'wood_wall', x: 3.5, z: 0.5, rotationY: 0 },
        { structureId: 'wood_wall', x: 4.5, z: 0.5, rotationY: 0 },
      ],
      [],
      getCoreStructureDefinition,
      32,
      blockedRanges
    );
    expect(batch.accepted.map((p) => p.x)).toEqual([1.5, 4.5]);
    expect(batch.rejected).toEqual([
      { structureId: 'wood_wall', reason: 'blocked_by_map' },
      { structureId: 'wood_wall', reason: 'blocked_by_map' },
    ]);
  });
});
