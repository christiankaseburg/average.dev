import type { BufferGeometry, Material, Matrix4 } from 'three';

/**
 * One drawable piece of a prop: a geometry + material and the transform of that piece relative to
 * the prop origin. Props (GLB or procedural placeholder) are expressed as a list of parts so they
 * can be drawn with `InstancedMesh` (one draw call per part, regardless of instance count).
 */
export interface PartDef {
  geometry: BufferGeometry;
  material: Material;
  /** Transform of this part relative to the prop origin. */
  local: Matrix4;
  /** When true the instanced mesh gets per-instance colors (e.g. the tile checker pattern). */
  perInstanceColor?: boolean;
  /** True when the part comes from a GLB (not a procedural placeholder). */
  fromModel?: boolean;
}
