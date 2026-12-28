import { describe, expect, it } from 'vitest';
import { getStructureDefinition } from './structureSpec';
import type { StructureDefinition, StructureSnapshot } from './types';
import {
  WALL_CONNECTION_MASK,
  buildOccupiedCellMap,
  computeAllWallConnectionProfiles,
  computeWallConnectionProfile,
  formatWallVariantKey,
  isAutoTilingWallDefinition,
  resolveEffectiveEdgeInset,
  resolveShapeAndRotation,
  rotateWorldInsetsToLocal,
} from './wallConnections';

const { NORTH, EAST, SOUTH, WEST } = WALL_CONNECTION_MASK;

function makeSnapshot(
  id: string,
  structureId: string,
  x: number,
  z: number,
  rotationY = 0
): StructureSnapshot {
  return {
    id,
    structureId,
    x,
    y: 0,
    z,
    rotationY,
    ownerSessionId: 'p1',
    createdAt: 1,
  };
}

function rotateLocalXZ(
  lx: number,
  lz: number,
  rotationY: number
): { wx: number; wz: number } {
  return {
    wx: lx * Math.cos(rotationY) + lz * Math.sin(rotationY),
    wz: -lx * Math.sin(rotationY) + lz * Math.cos(rotationY),
  };
}

describe('wallConnections', () => {
  const wall = getStructureDefinition('wall')!;
  const testBlock1x1: StructureDefinition = {
    id: 'test_block_1x1',
    name: 'Test Block',
    category: 'support',
    description: '1×1 inset fixture.',
    gridFootprint: { widthCells: 1, depthCells: 1 },
    dimensions: { width: 0.6, height: 1.8, depth: 0.6 },
    placementMode: 'single',
    primitive: { kind: 'tower_block', primaryColor: '#c7baa3', accentColor: '#8c7e6a' },
    wallConnection: { enabled: true, sides: 'all', mode: 'auto', edgeInsetMeters: 0.2 },
  };
  const testArch2x1: StructureDefinition = {
    id: 'test_arch_2x1',
    name: 'Test Arch',
    category: 'test',
    description: '2×1 x_ends fixture.',
    gridFootprint: { widthCells: 2, depthCells: 1 },
    dimensions: { width: 2.0, height: 1.8, depth: 0.55 },
    placementMode: 'single',
    primitive: { kind: 'tower_block', primaryColor: '#7a5c3e', accentColor: '#4f3a26' },
    wallConnection: { enabled: true, sides: 'x_ends', mode: 'auto', edgeInsetMeters: 0 },
  };
  const testTower2x2: StructureDefinition = {
    id: 'test_tower_2x2',
    name: 'Test Tower',
    category: 'test',
    description: '2×2 inset fixture.',
    gridFootprint: { widthCells: 2, depthCells: 2 },
    dimensions: { width: 2.0, height: 2.8, depth: 2.0 },
    placementMode: 'single',
    primitive: { kind: 'tower_block', primaryColor: '#9c9284', accentColor: '#6b6358' },
    wallConnection: { enabled: true, sides: 'all', mode: 'auto', edgeInsetMeters: 0.14 },
  };
  const fixtureDefs: Record<string, StructureDefinition> = {
    wall,
    test_block_1x1: testBlock1x1,
    test_arch_2x1: testArch2x1,
    test_tower_2x2: testTower2x2,
  };
  const resolveFixture = (id: string) => fixtureDefs[id] ?? getStructureDefinition(id);

  it('maps all 16 cardinal bitmasks onto canonical shapes and Three.js +Y rotations', () => {
    const cases: Array<{
      mask: number;
      expectedShape: string;
      expectedRot: number;
      expectedLocalArms: Array<[number, number]>;
    }> = [
      { mask: 0, expectedShape: 'isolated', expectedRot: 0, expectedLocalArms: [] },
      { mask: EAST, expectedShape: 'end', expectedRot: 0, expectedLocalArms: [[1, 0]] },
      {
        mask: NORTH,
        expectedShape: 'end',
        expectedRot: Math.PI / 2,
        expectedLocalArms: [[1, 0]],
      },
      {
        mask: WEST,
        expectedShape: 'end',
        expectedRot: Math.PI,
        expectedLocalArms: [[1, 0]],
      },
      {
        mask: SOUTH,
        expectedShape: 'end',
        expectedRot: -Math.PI / 2,
        expectedLocalArms: [[1, 0]],
      },
      {
        mask: EAST | WEST,
        expectedShape: 'straight',
        expectedRot: 0,
        expectedLocalArms: [
          [1, 0],
          [-1, 0],
        ],
      },
      {
        mask: NORTH | SOUTH,
        expectedShape: 'straight',
        expectedRot: Math.PI / 2,
        expectedLocalArms: [
          [1, 0],
          [-1, 0],
        ],
      },
      {
        mask: EAST | SOUTH,
        expectedShape: 'corner',
        expectedRot: 0,
        expectedLocalArms: [
          [1, 0],
          [0, 1],
        ],
      },
      {
        mask: NORTH | EAST,
        expectedShape: 'corner',
        expectedRot: Math.PI / 2,
        expectedLocalArms: [
          [1, 0],
          [0, 1],
        ],
      },
      {
        mask: WEST | NORTH,
        expectedShape: 'corner',
        expectedRot: Math.PI,
        expectedLocalArms: [
          [1, 0],
          [0, 1],
        ],
      },
      {
        mask: SOUTH | WEST,
        expectedShape: 'corner',
        expectedRot: -Math.PI / 2,
        expectedLocalArms: [
          [1, 0],
          [0, 1],
        ],
      },
      {
        mask: EAST | SOUTH | WEST,
        expectedShape: 'tee',
        expectedRot: 0,
        expectedLocalArms: [
          [1, 0],
          [0, 1],
          [-1, 0],
        ],
      },
      {
        mask: NORTH | EAST | SOUTH,
        expectedShape: 'tee',
        expectedRot: Math.PI / 2,
        expectedLocalArms: [
          [1, 0],
          [0, 1],
          [-1, 0],
        ],
      },
      {
        mask: WEST | NORTH | EAST,
        expectedShape: 'tee',
        expectedRot: Math.PI,
        expectedLocalArms: [
          [1, 0],
          [0, 1],
          [-1, 0],
        ],
      },
      {
        mask: SOUTH | WEST | NORTH,
        expectedShape: 'tee',
        expectedRot: -Math.PI / 2,
        expectedLocalArms: [
          [1, 0],
          [0, 1],
          [-1, 0],
        ],
      },
      {
        mask: NORTH | EAST | SOUTH | WEST,
        expectedShape: 'cross',
        expectedRot: 0,
        expectedLocalArms: [
          [0, -1],
          [1, 0],
          [0, 1],
          [-1, 0],
        ],
      },
    ];

    for (const c of cases) {
      const resolved = resolveShapeAndRotation(c.mask, 0);
      expect(resolved.shape).toBe(c.expectedShape);
      expect(resolved.visualRotationY).toBeCloseTo(c.expectedRot, 5);

      let reconstructedMask = 0;
      for (const [lx, lz] of c.expectedLocalArms) {
        const { wx, wz } = rotateLocalXZ(lx, lz, resolved.visualRotationY);
        const rx = Math.round(wx);
        const rz = Math.round(wz);
        if (rz === -1) reconstructedMask |= NORTH;
        if (rx === 1) reconstructedMask |= EAST;
        if (rz === 1) reconstructedMask |= SOUTH;
        if (rx === -1) reconstructedMask |= WEST;
      }
      expect(reconstructedMask).toBe(c.mask);
    }

    // Isolated wall preserves fallback rotationY
    expect(resolveShapeAndRotation(0, Math.PI / 2)).toEqual({
      shape: 'isolated',
      visualRotationY: Math.PI / 2,
    });
  });

  it('rotates world insets to local frame consistently for every quarter turn', () => {
    const world = { north: 0.14, east: 0.2, south: 0.3, west: 0.4 };
    const rotations = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

    for (const rot of rotations) {
      const local = rotateWorldInsetsToLocal(world, rot);
      const localDirs: Array<[keyof typeof local, number, number]> = [
        ['north', 0, -1],
        ['east', 1, 0],
        ['south', 0, 1],
        ['west', -1, 0],
      ];
      for (const [key, lx, lz] of localDirs) {
        const { wx, wz } = rotateLocalXZ(lx, lz, rot);
        const rx = Math.round(wx);
        const rz = Math.round(wz);
        const expected =
          rz === -1
            ? world.north
            : rx === 1
              ? world.east
              : rz === 1
                ? world.south
                : world.west;
        expect(local[key]).toBeCloseTo(expected, 5);
      }
    }
  });

  it('connects the exact 10-wall 4×3 perimeter into 4 corners and 6 straight runs', () => {
    const structures: StructureSnapshot[] = [
      // Top row (z = 0.5)
      makeSnapshot('w1', 'wall', 0.5, 0.5),
      makeSnapshot('w2', 'wall', 1.5, 0.5),
      makeSnapshot('w3', 'wall', 2.5, 0.5),
      makeSnapshot('w4', 'wall', 3.5, 0.5),
      // Right middle
      makeSnapshot('w5', 'wall', 3.5, 1.5, Math.PI / 2),
      // Bottom row (z = 2.5)
      makeSnapshot('w6', 'wall', 3.5, 2.5),
      makeSnapshot('w7', 'wall', 2.5, 2.5),
      makeSnapshot('w8', 'wall', 1.5, 2.5),
      makeSnapshot('w9', 'wall', 0.5, 2.5),
      // Left middle
      makeSnapshot('w10', 'wall', 0.5, 1.5, Math.PI / 2),
    ];

    const profiles = computeAllWallConnectionProfiles(structures);
    expect(profiles.size).toBe(10);

    expect(profiles.get('w1')?.shape).toBe('corner');
    expect(profiles.get('w1')?.worldMask).toBe(EAST | SOUTH);
    expect(profiles.get('w4')?.shape).toBe('corner');
    expect(profiles.get('w4')?.worldMask).toBe(SOUTH | WEST);
    expect(profiles.get('w6')?.shape).toBe('corner');
    expect(profiles.get('w6')?.worldMask).toBe(NORTH | WEST);
    expect(profiles.get('w9')?.shape).toBe('corner');
    expect(profiles.get('w9')?.worldMask).toBe(NORTH | EAST);

    for (const id of ['w2', 'w3', 'w5', 'w7', 'w8', 'w10']) {
      expect(profiles.get(id)?.shape).toBe('straight');
    }
  });

  it('connects walls flush to inset blocks, towers, and archway ends only', () => {
    const structures: StructureSnapshot[] = [
      makeSnapshot('block_1', 'test_block_1x1', 0.5, 0.5),
      makeSnapshot('wall_east_of_block', 'wall', 1.5, 0.5),
      makeSnapshot('tower_1', 'test_tower_2x2', 4, 1),
      makeSnapshot('wall_west_of_tower', 'wall', 2.5, 0.5),
      // Archway at (0, 3.5) occupying cells (-1, 3) and (0, 3), oriented along X
      makeSnapshot('arch_h', 'test_arch_2x1', 0, 3.5, 0),
      makeSnapshot('wall_arch_west', 'wall', -1.5, 3.5),
      makeSnapshot('wall_arch_doorway', 'wall', -0.5, 2.5),
      // Archway rotated along Z at (6.5, 4) occupying (6, 3) and (6, 4), clear of tower_1
      makeSnapshot('arch_v', 'test_arch_2x1', 6.5, 4, Math.PI / 2),
      makeSnapshot('wall_arch_north_end', 'wall', 6.5, 2.5),
      makeSnapshot('wall_arch_side_open', 'wall', 5.5, 3.5),
    ];

    const profiles = computeAllWallConnectionProfiles(structures, resolveFixture);

    // Wall between block (West, 0.20m) and wall (East, 0m)
    const eastOfBlock = profiles.get('wall_east_of_block')!;
    expect(eastOfBlock.shape).toBe('straight');
    expect(eastOfBlock.worldInsets.west).toBeCloseTo(0.2, 5);
    expect(eastOfBlock.worldInsets.east).toBeCloseTo(0, 5);
    expect(formatWallVariantKey('wall', eastOfBlock)).toBe('wall:straight:0,0,0,200');

    // Wall between wall (West, 0m) and tower (East, 0.14m)
    const westOfTower = profiles.get('wall_west_of_tower')!;
    expect(westOfTower.shape).toBe('straight');
    expect(westOfTower.worldInsets.east).toBeCloseTo(0.14, 5);

    // Horizontal archway accepts wall on its West end, rejects wall at its North doorway
    expect(profiles.get('wall_arch_west')?.worldMask).toBe(EAST);
    expect(profiles.get('wall_arch_west')?.worldInsets.east).toBe(0);
    expect(profiles.get('wall_arch_doorway')?.worldMask).toBe(0);
    expect(profiles.get('wall_arch_doorway')?.shape).toBe('isolated');

    // Vertical archway accepts wall on its North end, rejects wall on its West opening
    expect(profiles.get('wall_arch_north_end')?.worldMask).toBe(SOUTH);
    expect(profiles.get('wall_arch_side_open')?.worldMask).toBe(0);
  });

  it('respects mode: model, modelUrl default, enabled: false, and autoBridgeStructures: false', () => {
    const modelBlock: StructureDefinition = {
      ...testBlock1x1,
      id: 'model_block',
      modelUrl: '/assets/models/structures/block.glb',
      wallConnection: {
        sides: 'all',
        edgeInsetMeters: 0.2,
      },
    };
    const explicitModelBlock: StructureDefinition = {
      ...testBlock1x1,
      id: 'explicit_model_block',
      wallConnection: {
        sides: 'all',
        mode: 'model',
        edgeInsetMeters: 0.2,
      },
    };
    const disabledBlock: StructureDefinition = {
      ...testBlock1x1,
      id: 'disabled_block',
      wallConnection: {
        enabled: false,
        sides: 'all',
        edgeInsetMeters: 0.2,
      },
    };

    expect(isAutoTilingWallDefinition(wall)).toBe(true);
    expect(isAutoTilingWallDefinition(testBlock1x1)).toBe(false);
    expect(isAutoTilingWallDefinition(testArch2x1)).toBe(false);
    expect(isAutoTilingWallDefinition(testTower2x2)).toBe(false);

    expect(resolveEffectiveEdgeInset(testBlock1x1)).toBeCloseTo(0.2, 5);
    expect(resolveEffectiveEdgeInset(testBlock1x1, { autoBridgeStructures: false })).toBe(0);
    expect(resolveEffectiveEdgeInset(modelBlock)).toBe(0);
    expect(resolveEffectiveEdgeInset(explicitModelBlock)).toBe(0);
    expect(resolveEffectiveEdgeInset(disabledBlock)).toBe(0);

    const defs: Record<string, StructureDefinition> = {
      wall,
      test_block_1x1: testBlock1x1,
      disabled_block: disabledBlock,
      model_block: modelBlock,
    };
    const resolver = (id: string) => defs[id];
    const items: StructureSnapshot[] = [
      makeSnapshot('b', 'test_block_1x1', 0.5, 0.5),
      makeSnapshot('w', 'wall', 1.5, 0.5),
      makeSnapshot('w2', 'wall', 2.5, 0.5),
      makeSnapshot('db', 'disabled_block', 1.5, 1.5),
      makeSnapshot('mb', 'model_block', 2.5, 1.5),
    ];

    const cellMap = buildOccupiedCellMap(items, resolver);
    // With autoBridgeStructures: false, wall connects to w2 (wall) only, not test_block_1x1/db/mb
    const wallOnly = computeWallConnectionProfile(items[1], cellMap, {
      autoBridgeStructures: false,
    });
    expect(wallOnly.worldMask).toBe(EAST);

    // With default autoBridgeStructures: true, wall bridges to test_block_1x1 (0.2) and ignores disabled_block
    const withAuto = computeWallConnectionProfile(items[1], cellMap);
    expect(withAuto.worldMask).toBe(WEST | EAST);
    expect(withAuto.worldInsets.west).toBeCloseTo(0.2, 5);

    // model_block still accepts connection but with 0m procedural inset
    const wallNextToModel = computeWallConnectionProfile(items[2], cellMap);
    expect(wallNextToModel.worldMask).toBe(WEST | SOUTH);
    expect(wallNextToModel.worldInsets.south).toBe(0);
  });

  it('skips the front (+Z) ladder side on wood_tower across all 4 rotations and bridges 0.22m on the other 3 sides', () => {
    const cases: Array<{
      rot: number;
      blockedWall: [number, number];
      connectedWalls: Array<[number, number]>;
    }> = [
      // rot = 0 => ladder faces +Z (South); wall at South (z=3.5) is skipped
      {
        rot: 0,
        blockedWall: [1.5, 3.5],
        connectedWalls: [
          [1.5, -0.5],
          [3.5, 1.5],
          [-0.5, 1.5],
        ],
      },
      // rot = +PI/2 => ladder faces +X (East); wall at East (x=3.5) is skipped
      {
        rot: Math.PI / 2,
        blockedWall: [3.5, 1.5],
        connectedWalls: [
          [1.5, -0.5],
          [1.5, 3.5],
          [-0.5, 1.5],
        ],
      },
      // rot = PI => ladder faces -Z (North); wall at North (z=-0.5) is skipped
      {
        rot: Math.PI,
        blockedWall: [1.5, -0.5],
        connectedWalls: [
          [1.5, 3.5],
          [3.5, 1.5],
          [-0.5, 1.5],
        ],
      },
      // rot = -PI/2 => ladder faces -X (West); wall at West (x=-0.5) is skipped
      {
        rot: -Math.PI / 2,
        blockedWall: [-0.5, 1.5],
        connectedWalls: [
          [1.5, -0.5],
          [3.5, 1.5],
          [1.5, 3.5],
        ],
      },
    ];

    for (const c of cases) {
      const structures: StructureSnapshot[] = [
        // 3×3 tower centered at (1.5, 1.5) occupying [0, 3) × [0, 3)
        makeSnapshot('t', 'wood_tower', 1.5, 1.5, c.rot),
        makeSnapshot('w_blocked', 'wood_wall', c.blockedWall[0], c.blockedWall[1]),
        ...c.connectedWalls.map(([wx, wz], idx) =>
          makeSnapshot(`w_ok_${idx}`, 'wood_wall', wx, wz)
        ),
      ];
      const profiles = computeAllWallConnectionProfiles(structures);
      expect(profiles.get('w_blocked')?.worldMask).toBe(0);
      for (let i = 0; i < c.connectedWalls.length; i += 1) {
        const p = profiles.get(`w_ok_${i}`)!;
        expect(p.worldMask).not.toBe(0);
        const maxInset = Math.max(
          p.worldInsets.north,
          p.worldInsets.east,
          p.worldInsets.south,
          p.worldInsets.west
        );
        expect(maxInset).toBeCloseTo(0.22, 5);
      }
    }
  });
});
