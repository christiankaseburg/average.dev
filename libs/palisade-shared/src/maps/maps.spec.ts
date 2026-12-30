import { describe, expect, it } from 'vitest';
import {
  applyValidatedPlacements,
  evaluateSinglePlacement,
  getCoreStructureDefinition,
  getStructureDefinition,
} from '../building';
import {
  createProjectileState,
  getProjectileDefinition,
  resolveMeleeAttack,
  stepProjectileSimulation,
} from '../combat';
import { COMBAT_WEAPON_PROFILES, stepPlayerMovement } from '../player';
import {
  DEFAULT_GAME_MAP_ID,
  MAP_CATALOG,
  MAP_GAME_LIMITS,
  PLAYGROUND_DEFAULT_MAP_ID,
  buildMapColliders,
  computeMapPlayerSpawnPosition,
  createInitialResourceSnapshots,
  getDefaultGameMapDefinition,
  getMapDefinition,
  getPlaygroundDefaultMapDefinition,
  getRequiredMapAssetKeys,
  parseMapDefinitionJson,
  validateMapDefinition,
} from './index';

describe('maps module', () => {
  it('validates every built-in map against schema rules and MAP_GAME_LIMITS', () => {
    expect(MAP_CATALOG.length).toBeGreaterThanOrEqual(2);
    expect(getDefaultGameMapDefinition().id).toBe(DEFAULT_GAME_MAP_ID);
    expect(getPlaygroundDefaultMapDefinition().id).toBe(PLAYGROUND_DEFAULT_MAP_ID);

    for (const map of MAP_CATALOG) {
      const result = validateMapDefinition(map);
      expect(result.errors).toEqual([]);
      expect(result.valid).toBe(true);
      expect(map.playableSize).toBeLessThanOrEqual(MAP_GAME_LIMITS.maxMapSize);
      expect(map.maxPlayers).toBeLessThanOrEqual(MAP_GAME_LIMITS.hardMaxPlayers);
      expect(map.recommendedMaxNpcs).toBeLessThanOrEqual(MAP_GAME_LIMITS.hardMaxActiveNpcs);
      expect(map.props.length + map.resources.length).toBeLessThanOrEqual(
        MAP_GAME_LIMITS.maxInstancedMapProps
      );
    }
  });

  it('keeps the greek_wilderness central spawn clearing unobstructed', () => {
    const map = getMapDefinition('greek_wilderness')!;
    const resources = createInitialResourceSnapshots(map);
    const colliders = buildMapColliders(map, resources);
    const center = map.playerSpawnCenter;

    for (const circle of colliders.movementCircles) {
      const dist = Math.hypot(circle.x - center.x, circle.z - center.z);
      expect(dist).toBeGreaterThanOrEqual(center.safeRadius);
    }

    const spawn0 = computeMapPlayerSpawnPosition(map, 0);
    const spawn1 = computeMapPlayerSpawnPosition(map, 1);
    expect(spawn0.x).toBe(0);
    expect(spawn0.z).toBe(0);
    expect(Math.hypot(spawn1.x, spawn1.z)).toBeGreaterThan(2);
  });

  it('rejects invalid map JSON payloads in parseMapDefinitionJson', () => {
    expect(() =>
      parseMapDefinitionJson(JSON.stringify({ version: 2, id: 'bad' }))
    ).toThrow(/Invalid map definition/);

    const base = getMapDefinition('greek_wilderness')!;
    expect(() =>
      parseMapDefinitionJson(JSON.stringify({ ...base, playableSize: 129 }))
    ).toThrow(/playableSize/);

    expect(() =>
      parseMapDefinitionJson(
        JSON.stringify({
          ...base,
          ground: { ...base.ground, rows: ['GGG'] },
        })
      )
    ).toThrow(/rows/);

    expect(() =>
      parseMapDefinitionJson(
        JSON.stringify({
          ...base,
          props: [{ id: 'x', objectId: 'nonexistent_prop', x: 0, z: 0, rotationY: 0, scale: 1 }],
        })
      )
    ).toThrow(/objectId/);
  });

  it('returns all 10 wilderness asset keys including depleted stump and rubble', () => {
    const map = getMapDefinition('greek_wilderness')!;
    const keys = getRequiredMapAssetKeys(map);
    expect(keys).toEqual(
      expect.arrayContaining([
        'tree_olive',
        'tree_pine',
        'tree_stump',
        'rock_boulder',
        'stone_rubble',
        'ruin_pillar',
        'olive_shrub',
        'grass_tuft',
        'stone_path_slab',
        'border_cliff',
      ])
    );
  });

  it('swaps depleted resource nodes to smaller stump/rubble colliders and disables projectile blocking', () => {
    const map = getMapDefinition('greek_wilderness')!;
    const treeNode = createInitialResourceSnapshots(map).find((r) => r.resourceType === 'wood')!;
    const boulderNode = createInitialResourceSnapshots(map).find((r) => r.resourceType === 'stone')!;

    const live = buildMapColliders(map, [treeNode, boulderNode]);
    const depleted = buildMapColliders(map, [
      { ...treeNode, remaining: 0 },
      { ...boulderNode, remaining: 0 },
    ]);

    const liveTree = live.movementCircles.find((c) => c.id === treeNode.id)!;
    const depletedTree = depleted.movementCircles.find((c) => c.id === treeNode.id)!;
    expect(depletedTree.radius).toBeLessThan(liveTree.radius);

    const liveBoulder = live.movementCircles.find((c) => c.id === boulderNode.id)!;
    const depletedBoulder = depleted.movementCircles.find((c) => c.id === boulderNode.id)!;
    expect(depletedBoulder.radius).toBeLessThan(liveBoulder.radius);

    expect(depleted.projectileBoxes.length).toBeLessThan(live.projectileBoxes.length);
  });

  it('defines quadrant_citadel with 4 non-overlapping half-width cardinal rectangular sectors', () => {
    const map = getMapDefinition('quadrant_citadel')!;
    expect(map.playableSize).toBe(104);
    expect(map.sectors).toHaveLength(4);
    const sectors = map.sectors!;

    for (let i = 0; i < sectors.length; i += 1) {
      const p = sectors[i].playableBounds;
      const b = sectors[i].buildBounds;
      const playW = p.maxX - p.minX;
      const playD = p.maxZ - p.minZ;
      expect(Math.min(playW, playD)).toBe(12);
      expect(Math.max(playW, playD)).toBe(33);
      const buildW = b.maxX - b.minX;
      const buildD = b.maxZ - b.minZ;
      expect(Math.min(buildW, buildD)).toBe(12);
      expect(Math.max(buildW, buildD)).toBe(24);

      for (let j = i + 1; j < sectors.length; j += 1) {
        const a = sectors[i].playableBounds;
        const c = sectors[j].playableBounds;
        const overlapsX = a.minX < c.maxX && a.maxX > c.minX;
        const overlapsZ = a.minZ < c.maxZ && a.maxZ > c.minZ;
        expect(overlapsX && overlapsZ).toBe(false);
      }
    }

    const result = validateMapDefinition(map);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(map.props.length).toBeLessThanOrEqual(MAP_GAME_LIMITS.maxInstancedMapProps);

    // Walls placed flush against the inner canyon cliff faces (±6.0) must be buildable
    const woodWall = getStructureDefinition('wood_wall')!;
    const blockers = buildMapColliders(map).buildBlockerRanges;
    for (const pt of [
      { x: -5.5, z: -28.5 },
      { x: 5.5, z: -28.5 },
      { x: 28.5, z: -5.5 },
      { x: 28.5, z: 5.5 },
    ]) {
      const ev = evaluateSinglePlacement(
        woodWall,
        pt.x,
        pt.z,
        0,
        [],
        map.playableSize,
        getStructureDefinition,
        blockers
      );
      expect(ev.isValid).toBe(true);
    }
  });

  it('blocks player movement on map circles and expands clamp bounds to 80x80', () => {
    const map = getMapDefinition('greek_wilderness')!;
    const resources = createInitialResourceSnapshots(map);
    const colliders = buildMapColliders(map, resources);
    const boulder = resources.find((r) => r.resourceType === 'stone')!;

    const player = {
      x: boulder.x - 2.2,
      z: boulder.z,
      rotationY: 0,
      vx: 0,
      vz: 0,
      action: 'idle' as const,
    };

    for (let i = 0; i < 20; i += 1) {
      stepPlayerMovement(
        player,
        { forward: false, backward: false, left: false, right: true, cameraYaw: 0 },
        0.05,
        {
          mapSize: map.playableSize,
          mapBoxes: colliders.movementBoxes,
          mapCircles: colliders.movementCircles,
        }
      );
    }

    expect(Math.hypot(player.x - boulder.x, player.z - boulder.z)).toBeGreaterThan(0.9);

    const runner = {
      x: 36,
      z: 0,
      rotationY: 0,
      vx: 0,
      vz: 0,
      action: 'idle' as const,
    };
    for (let i = 0; i < 40; i += 1) {
      stepPlayerMovement(
        runner,
        { forward: false, backward: false, left: false, right: true, cameraYaw: 0 },
        0.05,
        { mapSize: map.playableSize }
      );
    }
    expect(runner.x).toBeCloseTo(39.5, 1);
  });

  it('allows building across 80x80 while rejecting placements on resources and noBuildZones', () => {
    const map = getMapDefinition('greek_wilderness')!;
    const colliders = buildMapColliders(map);
    const firstTree = map.resources.find((r) => r.resourceType === 'wood')!;
    const northNbz = map.noBuildZones[0];

    const validFar = applyValidatedPlacements(
      [{ structureId: 'wood_wall', x: 24.5, z: 24.5, rotationY: 0 }],
      [],
      getCoreStructureDefinition,
      map.playableSize,
      colliders.buildBlockerRanges
    );
    expect(validFar.accepted.length).toBe(1);

    const onTree = applyValidatedPlacements(
      [{ structureId: 'wood_wall', x: firstTree.x, z: firstTree.z, rotationY: 0 }],
      [],
      getCoreStructureDefinition,
      map.playableSize,
      colliders.buildBlockerRanges
    );
    expect(onTree.accepted.length).toBe(0);
    expect(onTree.rejected[0].reason).toBe('blocked_by_map');

    const onSpawnZone = applyValidatedPlacements(
      [
        {
          structureId: 'wood_wall',
          x: (northNbz.minX + northNbz.maxX) / 2,
          z: (northNbz.minZ + northNbz.maxZ) / 2,
          rotationY: 0,
        },
      ],
      [],
      getCoreStructureDefinition,
      map.playableSize,
      colliders.buildBlockerRanges
    );
    expect(onSpawnZone.accepted.length).toBe(0);
    expect(onSpawnZone.rejected[0].reason).toBe('blocked_by_map');
  });

  it('blocks projectiles and melee LOS with map obstacle boxes', () => {
    const map = getMapDefinition('greek_wilderness')!;
    const boulder = map.resources.find((r) => r.resourceType === 'stone')!;
    const colliders = buildMapColliders(map);

    const arrowDef = getProjectileDefinition('wood_arrow')!;
    const proj = createProjectileState({
      id: 'p1',
      ownerId: 'a',
      origin: { x: boulder.x - 4, y: 0.9, z: boulder.z },
      direction: { x: 1, y: 0, z: 0 },
      definition: arrowDef,
      createdAtMs: 0,
    });
    const target = {
      id: 'b',
      kind: 'player' as const,
      x: boulder.x + 3,
      y: 0.5,
      z: boulder.z,
      radius: 0.48,
      height: 1.7,
      alive: true,
    };

    const res = stepProjectileSimulation(
      [proj],
      [],
      [target],
      0.1,
      colliders.projectileBoxes
    );
    expect(res.targetImpacts.length).toBe(0);

    const meleeSpec = COMBAT_WEAPON_PROFILES.sword.steps[0].delivery;
    if (meleeSpec.kind === 'melee') {
      const hits = resolveMeleeAttack(
        { id: 'a', x: boulder.x - 1.6, y: 0.5, z: boulder.z, aimYaw: Math.PI / 2 },
        { ...meleeSpec, rangeMeters: 5 },
        [target],
        [],
        colliders.projectileBoxes
      );
      expect(hits.length).toBe(0);
    }
  });
});
