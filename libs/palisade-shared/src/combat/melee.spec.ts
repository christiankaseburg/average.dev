import { describe, expect, it } from 'vitest';
import type { StructureSnapshot } from '../building';
import { buildSpatialBoxGrid, buildStructureColliders } from '../collision';
import { resolveMeleeAttack } from './melee';
import type { CombatantTarget } from './types';

function target(id: string, x: number, z: number, alive = true): CombatantTarget {
  return { id, kind: 'player', x, y: 0.5, z, radius: 0.48, height: 1.7, alive };
}

describe('resolveMeleeAttack', () => {
  it('hits alive targets inside range and forward cone while ignoring self/dead/behind', () => {
    const targets = [
      target('self', 0, 0),
      target('front', 0, 1.8),
      target('dead', 0, 1.4, false),
      target('behind', 0, -1.5),
      target('far', 0, 4.0),
    ];

    const hits = resolveMeleeAttack(
      { id: 'self', x: 0, y: 0.5, z: 0, aimYaw: 0 },
      { damage: 22, rangeMeters: 2.35, halfArcCos: 0.3 },
      targets,
      []
    );

    expect(hits).toHaveLength(1);
    expect(hits[0].targetId).toBe('front');
    expect(hits[0].damage).toBe(22);
  });

  it('blocks melee strikes through placed walls', () => {
    const wall: StructureSnapshot = {
      id: 'w1',
      structureId: 'wood_wall',
      x: 0,
      y: 0,
      z: 1,
      rotationY: 0,
      ownerSessionId: 'host',
      createdAt: 0,
    };

    const hits = resolveMeleeAttack(
      { id: 'self', x: 0, y: 0.5, z: 0, aimYaw: 0 },
      { damage: 22, rangeMeters: 2.5, halfArcCos: 0.3 },
      [target('behind-wall', 0, 2.0)],
      [wall]
    );

    expect(hits).toHaveLength(0);
  });

  it('uses provided SpatialBoxGrid for melee occlusion identically to brute-force', () => {
    const wall: StructureSnapshot = {
      id: 'w1',
      structureId: 'wood_wall',
      x: 0,
      y: 0,
      z: 1,
      rotationY: 0,
      ownerSessionId: 'host',
      createdAt: 0,
    };
    const grid = buildSpatialBoxGrid(buildStructureColliders([wall]));

    const blockedHits = resolveMeleeAttack(
      { id: 'self', x: 0, y: 0.5, z: 0, aimYaw: 0 },
      { damage: 22, rangeMeters: 2.5, halfArcCos: 0.3 },
      [target('behind-wall', 0, 2.0)],
      [],
      [],
      grid
    );
    expect(blockedHits).toHaveLength(0);

    const openHits = resolveMeleeAttack(
      { id: 'self', x: 0, y: 0.5, z: 0, aimYaw: 0 },
      { damage: 22, rangeMeters: 2.5, halfArcCos: 0.3 },
      [target('same-side', 0, 0.7)],
      [],
      [],
      grid
    );
    expect(openHits).toHaveLength(1);
    expect(openHits[0].targetId).toBe('same-side');
  });
});
