import { describe, expect, it } from 'vitest';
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
import { WORLD_GRID_CONFIG } from './constants';
import { CLIENT_COMMANDS, SERVER_EVENTS } from './protocol';
import {
  CORE_STRUCTURES,
  PLAYGROUND_STRUCTURES,
  getCoreStructureDefinition,
  getStructureDefinition,
  isCoreStructureId,
  isValidStructureId,
} from './structureSpec';

describe('structureSpec and building math', () => {
  const wall = getStructureDefinition('wall')!;
  const pillar = getStructureDefinition('pillar')!;
  const gate = getStructureDefinition('gate_2x1')!;
  const tower = getStructureDefinition('watchtower_2x2')!;

  it('exposes core and playground catalogs with lookup helpers', () => {
    expect(CORE_STRUCTURES.map((s) => s.id)).toEqual(['wall', 'pillar']);
    expect(PLAYGROUND_STRUCTURES.map((s) => s.id)).toEqual([
      'wall',
      'pillar',
      'gate_2x1',
      'watchtower_2x2',
    ]);
    expect(isValidStructureId('wall')).toBe(true);
    expect(isValidStructureId('tower_invalid')).toBe(false);
    expect(isValidStructureId('toString')).toBe(false);
    expect(getStructureDefinition('toString')).toBeUndefined();
  });

  it('snaps rotation to 90-degree increments and swaps footprint on quarter turns', () => {
    expect(snapRotation90(0.1)).toBeCloseTo(0, 5);
    expect(snapRotation90(Math.PI / 2 - 0.1)).toBeCloseTo(Math.PI / 2, 5);
    expect(snapRotation90(-Math.PI / 2 + 0.1)).toBeCloseTo(-Math.PI / 2, 5);
    expect(snapRotation90(Math.PI * 2)).toBeCloseTo(0, 5);

    expect(getEffectiveGridFootprint(gate, 0)).toEqual({ widthCells: 2, depthCells: 1 });
    expect(getEffectiveGridFootprint(gate, Math.PI / 2)).toEqual({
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
    expect(snapWorldToGrid(pillar, -0.1, -2.9, 0, 32)).toEqual({
      x: -0.5,
      z: -2.5,
      rotationY: 0,
    });

    // 2×2 tower snaps to integer grid intersections
    expect(snapWorldToGrid(tower, 0.4, 1.6, 0, 32)).toEqual({
      x: 0,
      z: 2,
      rotationY: 0,
    });

    // 2×1 gate mixes even X and odd Z at 0°, swaps at 90°
    expect(snapWorldToGrid(gate, 0.4, 0.2, 0, 32)).toEqual({
      x: 0,
      z: 0.5,
      rotationY: 0,
    });
    expect(snapWorldToGrid(gate, 0.4, 0.2, Math.PI / 2, 32)).toEqual({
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
    expect(snapWorldToGrid(tower, -50, 50, 0, 32)).toEqual({
      x: -15,
      z: 15,
      rotationY: 0,
    });
    expect(isPlacementWithinMap(tower, 15, 15, 0, 32)).toBe(true);
    expect(isPlacementWithinMap(tower, 15.5, 15, 0, 32)).toBe(false);
  });

  it('detects cell overlap accurately including rotated multi-cell structures', () => {
    expect(computeOccupiedCellRange(gate, 0, 0.5, 0)).toEqual({
      minX: -1,
      maxX: 1,
      minZ: 0,
      maxZ: 1,
    });

    const existing = [{ structureId: 'gate_2x1', x: 0, z: 0.5, rotationY: 0 }];
    expect(hasStructureOverlap(wall, 0.5, 0.5, 0, existing)).toBe(true);
    expect(hasStructureOverlap(wall, -0.5, 0.5, 0, existing)).toBe(true);
    expect(hasStructureOverlap(wall, 1.5, 0.5, 0, existing)).toBe(false);

    // Adjacent rotated gate shares no cells if positioned cleanly beside it
    expect(hasStructureOverlap(gate, 1.5, 1, Math.PI / 2, existing)).toBe(false);
    // Overlapping rotated gate hits cell (0, 0)
    expect(hasStructureOverlap(gate, 0.5, 1, Math.PI / 2, existing)).toBe(true);

    const invalid = evaluateSinglePlacement(pillar, 0.2, 0.3, 0, existing, 32);
    expect(invalid.isValid).toBe(false);
    const valid = evaluateSinglePlacement(pillar, 2.2, 0.3, 0, existing, 32);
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
      { structureId: 'wall', x: 0.5, z: 0.5, rotationY: Math.PI / 2, isValid: true },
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

    const obstacle = [{ structureId: 'pillar', x: 2.5, z: 0.5, rotationY: 0 }];
    const lPath = computeWallLinePlacements(
      wall,
      { x: 0.1, z: 0.1 },
      { x: 2.1, z: 1.1 },
      0,
      obstacle,
      32
    );
    expect(lPath).toEqual([
      { structureId: 'wall', x: 0.5, z: 0.5, rotationY: 0, isValid: true },
      { structureId: 'wall', x: 1.5, z: 0.5, rotationY: 0, isValid: true },
      { structureId: 'wall', x: 2.5, z: 0.5, rotationY: 0, isValid: false },
      { structureId: 'wall', x: 2.5, z: 1.5, rotationY: Math.PI / 2, isValid: true },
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
        { structureId: 'pillar', x: Number.NaN, z: 0, rotationY: 0 },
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
    expect(isCoreStructureId('pillar')).toBe(true);
    expect(isCoreStructureId('gate_2x1')).toBe(false);
    expect(isCoreStructureId('watchtower_2x2')).toBe(false);
    expect(isCoreStructureId('toString')).toBe(false);
    expect(getCoreStructureDefinition('wall')?.id).toBe('wall');
    expect(getCoreStructureDefinition('gate_2x1')).toBeUndefined();
    expect(getCoreStructureDefinition('toString')).toBeUndefined();
  });

  it('applies validated placements and reports unknown, disallowed, and overlapping rejections', () => {
    const existing = [{ structureId: 'wall', x: 0.5, z: 0.5, rotationY: 0 }];
    const result = applyValidatedPlacements(
      [
        { structureId: 'wall', x: 0.2, z: 0.2, rotationY: 0 }, // overlaps existing
        { structureId: 'pillar', x: 1.2, z: 0.2, rotationY: 0 }, // accepted
        { structureId: 'wall', x: 1.4, z: 0.4, rotationY: 0 }, // overlaps intra-batch pillar
        { structureId: 'gate_2x1', x: 3.0, z: 0.5, rotationY: 0 }, // disallowed in core catalog
        { structureId: 'nonexistent', x: 5.5, z: 0.5, rotationY: 0 }, // unknown
      ],
      existing,
      getCoreStructureDefinition,
      32
    );

    expect(result.accepted).toEqual([
      { structureId: 'pillar', x: 1.5, z: 0.5, rotationY: 0 },
    ]);
    expect(result.rejected).toEqual([
      { structureId: 'wall', reason: 'overlap' },
      { structureId: 'wall', reason: 'overlap' },
      { structureId: 'gate_2x1', reason: 'unknown_structure' },
      { structureId: 'nonexistent', reason: 'unknown_structure' },
    ]);
  });

  it('uses directional cmd: and evt: prefixes for protocol constants', () => {
    for (const command of Object.values(CLIENT_COMMANDS)) {
      expect(command.startsWith('cmd:')).toBe(true);
    }
    for (const event of Object.values(SERVER_EVENTS)) {
      expect(event.startsWith('evt:')).toBe(true);
    }
  });
});
