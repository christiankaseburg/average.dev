export interface WorldBox {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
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
