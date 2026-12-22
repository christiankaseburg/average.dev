export interface BoxCollider {
  kind: 'box';
  id: string;
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  /** Inactive colliders are ignored (e.g. a fallen tile). */
  active: boolean;
}

/** A vertical cylinder that only blocks horizontal movement (bumpers, pillars). */
export interface CylinderCollider {
  kind: 'cylinder';
  id: string;
  x: number;
  z: number;
  radius: number;
  minY: number;
  maxY: number;
  active: boolean;
}

export type Collider = BoxCollider | CylinderCollider;

export function createBox(
  id: string,
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number
): BoxCollider {
  return {
    kind: 'box',
    id,
    minX: cx - sx / 2,
    maxX: cx + sx / 2,
    minY: cy - sy / 2,
    maxY: cy + sy / 2,
    minZ: cz - sz / 2,
    maxZ: cz + sz / 2,
    active: true,
  };
}

export function createCylinder(
  id: string,
  x: number,
  z: number,
  radius: number,
  minY: number,
  maxY: number
): CylinderCollider {
  return { kind: 'cylinder', id, x, z, radius, minY, maxY, active: true };
}

/** Moving damaging shapes evaluated each tick by minigames (not blocking). */
export type HazardShape =
  | { kind: 'sphere'; id: string; x: number; y: number; z: number; radius: number }
  /** A horizontal capsule at height `y` (e.g. a sweeper arm), from (x1,z1) to (x2,z2). */
  | { kind: 'segment'; id: string; x1: number; z1: number; x2: number; z2: number; y: number; radius: number }
  /** A vertical cylinder (e.g. a sweeper post). */
  | { kind: 'cylinder'; id: string; x: number; z: number; radius: number; minY: number; maxY: number }
  | {
      kind: 'box';
      id: string;
      minX: number;
      minY: number;
      minZ: number;
      maxX: number;
      maxY: number;
      maxZ: number;
    };
