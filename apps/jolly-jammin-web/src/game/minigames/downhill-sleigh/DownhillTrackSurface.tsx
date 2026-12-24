import { useEffect, useMemo } from 'react';
import { DoubleSide, MeshLambertMaterial, type BufferGeometry } from 'three';
import {
  BANK_COLOR,
  BANK_SHADE,
  CURB_COLORS,
  ROAD_COLORS,
  SHOULDER_COLOR,
} from '../sleigh-race/trackGeometry';
import {
  buildDownhillCheckerStrip,
  buildDownhillRibbon,
  downhillProfiles,
} from './downhillTrackGeometry';
import { getDownhillTrackBundle } from './downhillWorld';

const MOUNTAIN_SNOW = '#eaf4fb';
const MOUNTAIN_SHADE = '#dceaf6';

/**
 * 3D descending alpine mountain course: packed snow run, candy-striped curbs, deep snow shoulders,
 * raised snowbank walls, wide alpine mountain skirts, and checkered start/finish lines.
 */
export function DownhillTrackSurface() {
  const { def, built } = getDownhillTrackBundle();

  const { geometries, material } = useMemo(() => {
    const p = downhillProfiles(def.width, def.shoulder);
    const startS = def.decor.find((d) => d.kind === 'start_gate')?.s ?? 16;
    const geos: BufferGeometry[] = [
      buildDownhillRibbon(built, p.road, (cell) => ROAD_COLORS[Math.floor(cell / 3) % 2], 2),
      buildDownhillRibbon(built, p.curbLeft, (cell) => CURB_COLORS[cell % 2], 2),
      buildDownhillRibbon(built, p.curbRight, (cell) => CURB_COLORS[cell % 2], 2),
      buildDownhillRibbon(built, p.shoulderLeft, () => SHOULDER_COLOR, 4),
      buildDownhillRibbon(built, p.shoulderRight, () => SHOULDER_COLOR, 4),
      buildDownhillRibbon(built, p.bankLeft, (_cell, seg) => (seg % 2 === 0 ? BANK_COLOR : BANK_SHADE), 3),
      buildDownhillRibbon(built, p.bankRight, (_cell, seg) => (seg % 2 === 0 ? BANK_COLOR : BANK_SHADE), 3),
      buildDownhillRibbon(built, p.mountainLeft, (cell) => (cell % 2 === 0 ? MOUNTAIN_SNOW : MOUNTAIN_SHADE), 6),
      buildDownhillRibbon(built, p.mountainRight, (cell) => (cell % 2 === 0 ? MOUNTAIN_SNOW : MOUNTAIN_SHADE), 6),
      buildDownhillCheckerStrip(built, startS, 2.2, 16, 2, 0.08),
      buildDownhillCheckerStrip(built, built.finishS, 3.0, 16, 2, 0.08),
    ];
    const mat = new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide });
    return { geometries: geos, material: mat };
  }, [def, built]);

  useEffect(
    () => () => {
      geometries.forEach((g) => g.dispose());
      material.dispose();
    },
    [geometries, material]
  );

  return (
    <group>
      {geometries.map((geometry, index) => (
        <mesh key={index} geometry={geometry} material={material} receiveShadow />
      ))}
    </group>
  );
}
