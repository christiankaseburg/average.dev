export interface WorldBox {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
  /** Optional oriented bounding box (OBB) metadata for arbitrarily rotated XZ colliders. */
  readonly rotationY?: number;
  readonly centerX?: number;
  readonly centerZ?: number;
  readonly halfWidth?: number;
  readonly halfDepth?: number;
  readonly cosY?: number;
  readonly sinY?: number;
  /** Optional owning structure ID so self-fired turret projectiles pass through their source tower collider. */
  readonly ownerId?: string;
}

export interface CircleCollider2D {
  readonly id?: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

export interface CapsuleCollider3D {
  readonly x: number;
  readonly bottomY: number;
  readonly topY: number;
  readonly z: number;
  readonly radius: number;
}

export interface HorizontalPoint2D {
  readonly x: number;
  readonly z: number;
}
