import { useEffect, useMemo } from 'react';
import { DoubleSide, MeshLambertMaterial, type BufferGeometry } from 'three';
import {
  BANK_COLOR,
  BANK_SHADE,
  CURB_COLORS,
  ROAD_COLORS,
  SHOULDER_COLOR,
  buildCheckerStrip,
  buildRibbon,
  trackProfiles,
} from './trackGeometry';
import { getSleighTrackBundle } from './sleighWorld';

/**
 * The drivable ribbon: packed-snow road, candy-striped curbs, deep-snow shoulders, rounded
 * snowbanks and the checkered start line. All vertex-coloured, flat-shaded, a handful of draws.
 */
export function TrackSurface() {
  const { def, built } = getSleighTrackBundle();

  const { geometries, material } = useMemo(() => {
    const p = trackProfiles(def.width, def.shoulder);
    const geos: BufferGeometry[] = [
      buildRibbon(built, p.road, (cell) => ROAD_COLORS[Math.floor(cell / 3) % 2], 2),
      buildRibbon(built, p.curbLeft, (cell) => CURB_COLORS[cell % 2], 2),
      buildRibbon(built, p.curbRight, (cell) => CURB_COLORS[cell % 2], 2),
      buildRibbon(built, p.shoulderLeft, () => SHOULDER_COLOR, 4),
      buildRibbon(built, p.shoulderRight, () => SHOULDER_COLOR, 4),
      buildRibbon(built, p.bankLeft, (cell, seg) => (seg % 2 === 0 ? BANK_COLOR : BANK_SHADE), 3),
      buildRibbon(built, p.bankRight, (cell, seg) => (seg % 2 === 0 ? BANK_COLOR : BANK_SHADE), 3),
      buildCheckerStrip(built, 0),
    ];
    const mat = new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide });
    return { geometries: geos, material: mat };
  }, [def, built]);

  useEffect(
    () => () => {
      geometries.forEach((g) => g.dispose());
      material.dispose();
    },
    [geometries, material],
  );

  return (
    <group>
      {geometries.map((geometry, index) => (
        <mesh key={index} geometry={geometry} material={material} receiveShadow />
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]} receiveShadow>
        <planeGeometry args={[900, 900]} />
        <meshLambertMaterial color="#f2f8fd" />
      </mesh>
    </group>
  );
}
