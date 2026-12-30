import { describe, expect, it } from 'vitest';
import { buildSpatialBoxGrid, buildStructureColliders } from '../collision';
import type { StructureSnapshot } from '../building';
import {
  PROJECTILE_DEFINITIONS,
  computeAimDirectionFromYawPitch,
  createProjectileState,
  getProjectileDefinition,
  stepProjectileSimulation,
} from './projectiles';
import type { CombatantTarget } from './types';

function makeTarget(overrides: Partial<CombatantTarget> = {}): CombatantTarget {
  return {
    id: 'target-1',
    kind: 'player',
    x: 0,
    y: 0.5,
    z: 6,
    radius: 0.48,
    height: 1.7,
    alive: true,
    ...overrides,
  };
}

function makeWall(x: number, z: number): StructureSnapshot {
  return {
    id: 'wall-1',
    structureId: 'wood_wall',
    x,
    y: 0,
    z,
    rotationY: 0,
    ownerSessionId: 'host',
    createdAt: 0,
  };
}

describe('projectile simulation (domain-agnostic)', () => {
  it('exposes projectile definitions with zero weapon-class logic', () => {
    expect(Object.keys(PROJECTILE_DEFINITIONS)).toEqual([
      'wood_arrow',
      'fire_arrow',
      'arcane_orb',
      'ballista_bolt',
      'arcane_crystal_bolt',
      'crossbow_bolt',
      'firebomb_flask',
      'poison_flask',
    ]);
    expect(getProjectileDefinition('arcane_orb')?.physics.gravityMetersPerSec2).toBe(0);
    expect(getProjectileDefinition('wood_arrow')?.physics.gravityMetersPerSec2).toBeGreaterThan(0);
    expect(getProjectileDefinition('wood_arrow')?.visual.hasHalo).toBe(false);
    expect(getProjectileDefinition('fire_arrow')?.visual.hasHalo).toBe(true);
    expect(getProjectileDefinition('fire_arrow')?.visual.impactShaderEffectId).toBe(
      'fire_arrow_burst'
    );
    expect(getProjectileDefinition('arcane_orb')?.visual.impactShaderEffectId).toBe(
      'arcane_orb_burst'
    );
  });

  it('uses swept segment checks so fast projectiles hit targets without tunneling', () => {
    const def = getProjectileDefinition('fire_arrow')!;
    const proj = createProjectileState({
      id: 'p1',
      ownerId: 'attacker',
      origin: { x: 0, y: 1.1, z: 0 },
      direction: { x: 0, y: 0, z: 1 },
      definition: def,
      createdAtMs: 0,
    });
    const target = makeTarget({ z: 1.4 });
    // Single 0.1s tick advances 2.5m, sweeping directly past target at z=1.4
    const result = stepProjectileSimulation([proj], [], [target], 0.1);

    expect(result.active).toHaveLength(0);
    expect(result.removedIds).toEqual(['p1']);
    expect(result.targetImpacts).toHaveLength(1);
    expect(result.targetImpacts[0]).toMatchObject({
      targetId: 'target-1',
      damage: def.damage.baseDamage,
      isSplash: false,
    });
  });

  it('stops on placed structures and blocks hits behind walls', () => {
    const def = getProjectileDefinition('arcane_orb')!;
    const proj = createProjectileState({
      id: 'p2',
      ownerId: 'attacker',
      origin: { x: 0, y: 1.2, z: 0 },
      direction: computeAimDirectionFromYawPitch(0, 0),
      definition: def,
      createdAtMs: 0,
    });
    let active = [proj];
    let envImpacts: ReturnType<typeof stepProjectileSimulation>['environmentImpacts'] = [];
    let targetImpacts: ReturnType<typeof stepProjectileSimulation>['targetImpacts'] = [];
    for (let i = 0; i < 4 && active.length > 0; i += 1) {
      const result = stepProjectileSimulation(
        active,
        [makeWall(0, 3)],
        [makeTarget({ z: 5 })],
        0.1
      );
      active = result.active;
      envImpacts = [...envImpacts, ...result.environmentImpacts];
      targetImpacts = [...targetImpacts, ...result.targetImpacts];
    }

    expect(active).toHaveLength(0);
    expect(targetImpacts).toHaveLength(0);
    expect(envImpacts).toHaveLength(1);
    expect(envImpacts[0].surface).toBe('structure');
  });

  it('supports splash radius damage and excludes the owner', () => {
    const def = getProjectileDefinition('fire_arrow')!;
    const proj = createProjectileState({
      id: 'p3',
      ownerId: 'owner',
      origin: { x: 0, y: 1.2, z: 0 },
      direction: { x: 0, y: 0, z: 1 },
      definition: def,
      createdAtMs: 0,
    });
    const targets: CombatantTarget[] = [
      makeTarget({ id: 'owner', x: 0, z: 1.0 }),
      makeTarget({ id: 'direct', x: 0, z: 1.2 }),
      makeTarget({ id: 'nearby', x: 1.1, z: 1.2 }),
      makeTarget({ id: 'far', x: 4.5, z: 1.2 }),
    ];

    const result = stepProjectileSimulation([proj], [], targets, 0.1);
    expect(result.targetImpacts.map((i) => i.targetId)).toEqual(['direct', 'nearby']);
    expect(result.targetImpacts[0].isSplash).toBe(false);
    expect(result.targetImpacts[1].isSplash).toBe(true);
  });

  it('supports piercing projectiles via overrides passing through first target', () => {
    const def = getProjectileDefinition('arcane_orb')!;
    const proj = createProjectileState({
      id: 'p4',
      ownerId: 'attacker',
      origin: { x: 0, y: 1.2, z: 0 },
      direction: { x: 0, y: 0, z: 1 },
      definition: def,
      createdAtMs: 0,
      overrides: { pierceCount: 1, speedMetersPerSec: 23 },
    });
    const targets = [
      makeTarget({ id: 'first', x: 0, z: 1.0 }),
      makeTarget({ id: 'second', x: 0, z: 3.0 }),
    ];

    const step1 = stepProjectileSimulation([proj], [], targets, 0.08);
    expect(step1.targetImpacts.map((i) => i.targetId)).toEqual(['first']);
    expect(step1.active).toHaveLength(1);

    const step2 = stepProjectileSimulation(step1.active, [], targets, 0.1);
    expect(step2.targetImpacts.map((i) => i.targetId)).toEqual(['second']);
    expect(step2.active).toHaveLength(0);
  });

  it('applies gravity to ballistic projectiles and stops at ground', () => {
    const def = getProjectileDefinition('wood_arrow')!;
    const proj = createProjectileState({
      id: 'p5',
      ownerId: 'attacker',
      origin: { x: 0, y: 1.2, z: 0 },
      direction: { x: 0, y: 0, z: 1 },
      definition: def,
      createdAtMs: 0,
    });
    let active = [proj];
    let hitGround = false;
    for (let i = 0; i < 40; i += 1) {
      const res = stepProjectileSimulation(active, [], [], 0.05);
      active = res.active;
      if (res.environmentImpacts.some((e) => e.surface === 'ground')) {
        hitGround = true;
        break;
      }
    }
    expect(hitGround).toBe(true);
    expect(active).toHaveLength(0);
  });

  it('produces identical impacts using cachedSolidBoxes and solidBoxGrid without rebuilding AABBs', () => {
    const def = getProjectileDefinition('arcane_orb');
    if (!def) {
      throw new Error('Expected arcane_orb definition');
    }
    const walls = [makeWall(0, 3), makeWall(1, 3)];
    const cachedBoxes = buildStructureColliders(walls);
    const grid = buildSpatialBoxGrid(cachedBoxes);

    const makeProj = () =>
      createProjectileState({
        id: 'p-grid',
        ownerId: 'attacker',
        origin: { x: 0, y: 1.2, z: 0 },
        direction: computeAimDirectionFromYawPitch(0, 0),
        definition: def,
        createdAtMs: 0,
      });

    const target = makeTarget({ z: 5 });
    const resUncached = stepProjectileSimulation([makeProj()], walls, [target], 0.25);
    const resCached = stepProjectileSimulation([makeProj()], [], [target], 0.25, [], cachedBoxes);
    const resGrid = stepProjectileSimulation([makeProj()], [], [target], 0.25, [], cachedBoxes, grid);

    // dt is clamped to 0.1s; run 3 steps to hit wall at z=3
    const runSteps = (mode: 'uncached' | 'cached' | 'grid') => {
      let active = [makeProj()];
      for (let i = 0; i < 4 && active.length > 0; i += 1) {
        const res =
          mode === 'uncached'
            ? stepProjectileSimulation(active, walls, [target], 0.1)
            : mode === 'cached'
              ? stepProjectileSimulation(active, [], [target], 0.1, [], cachedBoxes)
              : stepProjectileSimulation(active, [], [target], 0.1, [], cachedBoxes, grid);
        if (res.environmentImpacts.length > 0) {
          return res.environmentImpacts[0];
        }
        active = res.active;
      }
      return null;
    };

    expect(resCached.active.length).toBe(resUncached.active.length);
    expect(resGrid.active.length).toBe(resUncached.active.length);

    const hitUncached = runSteps('uncached');
    const hitCached = runSteps('cached');
    const hitGrid = runSteps('grid');
    expect(hitUncached?.surface).toBe('structure');
    expect(hitCached?.hitPosition.z).toBeCloseTo(hitUncached?.hitPosition.z ?? -99, 6);
    expect(hitGrid?.hitPosition.z).toBeCloseTo(hitUncached?.hitPosition.z ?? -99, 6);
  });

  it('ignores a projectile owner structure collider while still hitting other structures', () => {
    const def = getProjectileDefinition('ballista_bolt')!;
    const sourceTower: StructureSnapshot = {
      id: 'tower-owner',
      structureId: 'coastal_watchtower',
      x: 0,
      y: 0,
      z: 0,
      rotationY: 0,
      ownerSessionId: 'p1',
      hp: 600,
      maxHp: 600,
    };
    const blockingWall = makeWall(0, 6);
    const boxes = buildStructureColliders([sourceTower, blockingWall]);

    const proj = createProjectileState({
      id: 'p-turret',
      ownerId: 'tower-owner',
      origin: { x: 0, y: 3.81, z: 0.92 },
      direction: computeAimDirectionFromYawPitch(0, 0),
      definition: def,
      createdAtMs: 0,
    });

    // Step through source tower region (z=0.92 -> z=3.5): must NOT self-collide
    const step1 = stepProjectileSimulation([proj], [sourceTower, blockingWall], [], 0.08, [], boxes);
    expect(step1.environmentImpacts).toHaveLength(0);
    expect(step1.active).toHaveLength(1);
    expect(step1.active[0].z).toBeGreaterThan(1.5);
  });
});
