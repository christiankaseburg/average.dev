import { describe, expect, it } from 'vitest';
import { getCoreStructureDefinition } from '../building';
import { getDefaultGameMapDefinition } from '../maps';
import { collectActorColliders, WorldCollisionIndex } from './worldCollisionIndex';

describe('WorldCollisionIndex', () => {
  it('rebuilds structure colliders and spatial grids lazily when marked dirty', () => {
    const map = getDefaultGameMapDefinition();
    const index = new WorldCollisionIndex(map, undefined, getCoreStructureDefinition);

    expect(index.getStructureColliders().length).toBe(0);
    const initialSolidGrid = index.getSolidBoxGrid();
    expect(index.getSolidBoxGrid()).toBe(initialSolidGrid);

    index.setStructures([
      {
        id: 'w1',
        structureId: 'wood_wall',
        x: 2.5,
        y: 0,
        z: 2.5,
        rotationY: 0,
        ownerSessionId: 'p1',
        createdAt: 1,
      },
    ]);

    expect(index.getStructureColliders().length).toBe(1);
    expect(index.getSolidBoxGrid()).not.toBe(initialSolidGrid);
    expect(index.getProjectileBoxGrid().size).toBeGreaterThanOrEqual(1);
  });

  it('collects actor colliders while excluding self, dead entities, and tower defenders', () => {
    const actors = collectActorColliders(
      [
        { id: 'p1', x: 0, z: 0, alive: true },
        { id: 'p2', x: 2, z: 0, alive: true },
        { id: 'p3', x: 4, z: 0, alive: false },
      ],
      [
        { id: 'n1', x: 6, z: 0, alive: true, role: 'attacker', collisionRadius: 0.45 },
        { id: 'n2', x: 8, z: 0, alive: true, role: 'defender' },
        { id: 'n3', x: 10, z: 0, alive: false, role: 'attacker' },
      ],
      'p1'
    );

    expect(actors.map((a) => a.id)).toEqual(['p2', 'n1']);
    expect(actors[1].radius).toBe(0.45);
  });
});
