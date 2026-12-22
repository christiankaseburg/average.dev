import { BoxGeometry, type BufferAttribute } from 'three';

/**
 * Box geometry whose UVs are in world units, so a repeating texture keeps the same scale on
 * boxes of any size (`metersPerRepeat` metres per texture repeat).
 */
export function boxWithWorldUVs(width: number, height: number, depth: number, metersPerRepeat: number): BoxGeometry {
  const geometry = new BoxGeometry(width, height, depth);
  const uv = geometry.getAttribute('uv') as BufferAttribute;
  // Face order in BoxGeometry: +x, -x, +y, -y, +z, -z (4 vertices each).
  const faceSizes: ReadonlyArray<readonly [number, number]> = [
    [depth, height],
    [depth, height],
    [width, depth],
    [width, depth],
    [width, height],
    [width, height],
  ];
  faceSizes.forEach(([u, v], face) => {
    for (let i = 0; i < 4; i += 1) {
      const index = face * 4 + i;
      uv.setXY(index, (uv.getX(index) * u) / metersPerRepeat, (uv.getY(index) * v) / metersPerRepeat);
    }
  });
  uv.needsUpdate = true;
  return geometry;
}
