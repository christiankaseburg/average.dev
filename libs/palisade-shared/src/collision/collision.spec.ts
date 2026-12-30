import { describe, expect, it } from 'vitest';
import type { StructureSnapshot } from '../building';
import {
  buildStructureColliders,
  clampMuzzleOriginToStructures,
  computeCircleBoxPush2D,
  createOrientedWorldBox,
  doesCircleOverlapBox2D,
  intersectSegmentBox,
  resolvePositionAgainstColliders,
  stepSweptCircleMovement,
} from './index';

function makeStructure(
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
    ownerSessionId: 'host',
    createdAt: 0,
  };
}

describe('shared reusable collision module', () => {
  it('builds tight shape-aware colliders for walls (isolated, rotated, corner, tee, end, cross) and towers', () => {
    // Isolated horizontal wood_wall hugs its 0.34m depth (±0.17m)
    const iso = buildStructureColliders([makeStructure('w1', 'wood_wall', 0.5, 0.5, 0)]);
    expect(iso).toHaveLength(1);
    expect(iso[0].minX).toBeCloseTo(0, 5);
    expect(iso[0].maxX).toBeCloseTo(1, 5);
    expect(iso[0].minZ).toBeCloseTo(0.33, 5);
    expect(iso[0].maxZ).toBeCloseTo(0.67, 5);

    // Rotated isolated wood_wall spans Z instead of X
    const rot = buildStructureColliders([
      makeStructure('w2', 'wood_wall', 0.5, 0.5, Math.PI / 2),
    ]);
    expect(rot).toHaveLength(1);
    expect(rot[0].minX).toBeCloseTo(0.33, 5);
    expect(rot[0].maxX).toBeCloseTo(0.67, 5);
    expect(rot[0].minZ).toBeCloseTo(0, 5);
    expect(rot[0].maxZ).toBeCloseTo(1, 5);

    // Wood tower uses inset base (3.0 - 2 * 0.22 = 2.56m => ±1.28m)
    const tower = buildStructureColliders([makeStructure('t1', 'wood_tower', 0.5, 0.5, 0)]);
    expect(tower).toHaveLength(1);
    expect(tower[0].maxX - tower[0].minX).toBeCloseTo(2.56, 5);
    expect(tower[0].maxZ - tower[0].minZ).toBeCloseTo(2.56, 5);

    // Corner + end shapes emit connected post and arm sub-boxes
    const cornerKit = buildStructureColliders([
      makeStructure('c1', 'wood_wall', 0.5, 0.5, 0),
      makeStructure('c2', 'wood_wall', 1.5, 0.5, 0),
      makeStructure('c3', 'wood_wall', 0.5, 1.5, Math.PI / 2),
    ]);
    expect(cornerKit.length).toBeGreaterThan(3);

    // Cross emits 5 sub-boxes (post + 4 arms)
    const cross = buildStructureColliders([
      makeStructure('x0', 'wood_wall', 0.5, 0.5, 0),
      makeStructure('xn', 'wood_wall', 0.5, -0.5, 0),
      makeStructure('xs', 'wood_wall', 0.5, 1.5, 0),
      makeStructure('xe', 'wood_wall', 1.5, 0.5, 0),
      makeStructure('xw', 'wood_wall', -0.5, 0.5, 0),
    ]);
    // 1 cross (5) + 4 end caps (2 each = 8) = 13 sub-boxes
    expect(cross).toHaveLength(13);
  });

  it('allows smooth travel through a 1-cell doorway between parallel wall segments', () => {
    const walls = buildStructureColliders([
      makeStructure('left', 'wood_wall', -0.5, 0.5, 0),
      makeStructure('right', 'wood_wall', 1.5, 0.5, 0),
    ]);
    // Gap sits cleanly in x ∈ [0.0, 1.0]; player radius 0.38m walks straight through x = 0.5
    const end = stepSweptCircleMovement(0.5, -1.0, 0.5, 2.0, 0.38, walls, []);
    expect(end.x).toBeCloseTo(0.5, 4);
    expect(end.z).toBeCloseTo(2.0, 4);
  });

  it('slides smoothly across collinear multi-tile wall seams with zero backward catching', () => {
    const walls = buildStructureColliders([
      makeStructure('w0', 'wood_wall', -1.5, 0.5, 0),
      makeStructure('w1', 'wood_wall', -0.5, 0.5, 0),
      makeStructure('w2', 'wood_wall', 0.5, 0.5, 0),
      makeStructure('w3', 'wood_wall', 1.5, 0.5, 0),
      makeStructure('w4', 'wood_wall', 2.5, 0.5, 0),
    ]);
    // w1, w2, w3 are all straight collinear segments (z face = 0.33); slide across seams x=0 and x=1
    let x = -0.4;
    let z = -0.05;
    for (let i = 0; i < 30; i += 1) {
      const next = stepSweptCircleMovement(x, z, x + 0.06, z + 0.04, 0.38, walls, []);
      expect(next.x).toBeCloseTo(x + 0.06, 4);
      expect(next.z).toBeCloseTo(-0.05, 4);
      x = next.x;
      z = next.z;
    }
    expect(x).toBeCloseTo(1.4, 3);
  });

  it('prevents tunneling through thin 0.34m walls during fast sub-stepped displacement', () => {
    const walls = buildStructureColliders([makeStructure('w1', 'wood_wall', 0.5, 0.5, 0)]);
    // Huge single step jumping from z = 0.0 to z = 1.2 straight through wall at [0.33, 0.67]
    const next = stepSweptCircleMovement(0.5, 0.0, 0.5, 1.2, 0.38, walls, []);
    expect(next.z).toBeLessThanOrEqual(0.33 - 0.38 + 1e-4);
  });

  it('pops a circle strictly inside a newly built box out to the nearest free face', () => {
    const walls = buildStructureColliders([makeStructure('w1', 'wood_wall', 0.5, 0.5, 0)]);
    expect(doesCircleOverlapBox2D(0.5, 0.45, 0.38, walls[0])).toBe(true);
    // Closer to north face (0.33) than south face (0.67)
    const popped = resolvePositionAgainstColliders(0.5, 0.45, 0.38, walls, []);
    expect(popped.z).toBeCloseTo(0.33 - 0.38, 4);
    expect(doesCircleOverlapBox2D(popped.x, popped.z, 0.38, walls[0])).toBe(false);
  });

  it('blocks circle-vs-circle overlap without allowing actors to push a player into a wall', () => {
    const walls = buildStructureColliders([makeStructure('w1', 'wood_wall', 0.5, 0.5, 0)]);
    // Player pressed flush against north wall face at z = -0.05; another actor sits just behind at z = -0.6
    const resolved = resolvePositionAgainstColliders(
      0.5,
      -0.05,
      0.38,
      walls,
      [{ id: 'other', x: 0.5, z: -0.6, radius: 0.38 }]
    );
    expect(resolved.z).toBeLessThanOrEqual(0.33 - 0.38 + 1e-4);
  });

  it('clamps projectile muzzle origin before a thin wall back face', () => {
    const walls = buildStructureColliders([makeStructure('w1', 'wood_wall', 0.5, 0.5, 0)]);
    const clamped = clampMuzzleOriginToStructures(
      { x: 0.5, y: 1.1, z: -0.05 },
      { x: 0.5, y: 1.1, z: 0.8 },
      walls
    );
    expect(clamped.z).toBeLessThan(0.33);
  });

  it('blocks center passage on closed wood_gate and leaves archway open when toggled open', () => {
    const closedGate = buildStructureColliders([
      {
        ...makeStructure('g1', 'wood_gate', 0, 0.5, 0),
        interactionState: 'closed',
      },
    ]);
    expect(closedGate).toHaveLength(1);
    const blockedEnd = stepSweptCircleMovement(0, -1.0, 0, 2.0, 0.38, closedGate, []);
    expect(blockedEnd.z).toBeLessThan(0.26);

    const openGate = buildStructureColliders([
      {
        ...makeStructure('g1', 'wood_gate', 0, 0.5, 0),
        interactionState: 'open',
      },
    ]);
    expect(openGate).toHaveLength(2);
    const passEnd = stepSweptCircleMovement(0, -1.0, 0, 2.0, 0.38, openGate, []);
    expect(passEnd.x).toBeCloseTo(0, 4);
    expect(passEnd.z).toBeCloseTo(2.0, 4);
  });

  it('supports true oriented bounding boxes (OBB) for arbitrarily rotated props and rays', () => {
    // 3.1m wide x 0.64m deep curb rotated 45° (+PI/4) centered at origin
    const obb = createOrientedWorldBox(0, 0, 1.55, 0.32, 0, 0.58, Math.PI / 4);
    expect(obb.rotationY).toBeCloseTo(Math.PI / 4, 5);
    expect(obb.halfWidth).toBeCloseTo(1.55, 5);
    expect(obb.halfDepth).toBeCloseTo(0.32, 5);

    // Enclosing AABB corner (1.2, 1.2) is strictly inside min/max AABB, yet clearly outside the 45° wall!
    expect(obb.maxX).toBeGreaterThan(1.2);
    expect(obb.maxZ).toBeGreaterThan(1.2);
    expect(doesCircleOverlapBox2D(1.2, 1.2, 0.1, obb)).toBe(false);

    // Point near angled curb face DOES overlap and pushes along the true rotated face normal
    const push = computeCircleBoxPush2D(0.32, 0.32, 0.25, obb);
    expect(push).not.toBeNull();
    expect(push!.pushX).toBeCloseTo(push!.pushZ, 4);

    // Ray passing through the empty AABB corner misses the OBB; ray crossing center hits cleanly
    expect(
      intersectSegmentBox({ x: 1.2, y: 0.3, z: 0.6 }, { x: 1.2, y: 0.3, z: 1.5 }, obb)
    ).toBeNull();
    const hitT = intersectSegmentBox({ x: -1, y: 0.3, z: -1 }, { x: 1, y: 0.3, z: 1 }, obb);
    expect(hitT).not.toBeNull();
    expect(hitT!).toBeGreaterThan(0.2);
    expect(hitT!).toBeLessThan(0.6);

    // Moving cleanly along the empty corner slides right past without hitting phantom AABB walls
    const passed = stepSweptCircleMovement(1.2, 0.5, 1.2, 1.6, 0.2, [obb], []);
    expect(passed.x).toBeCloseTo(1.2, 4);
    expect(passed.z).toBeCloseTo(1.6, 4);
  });
});
