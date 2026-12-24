import { useEffect, useMemo } from 'react';
import {
  CylinderGeometry,
  DoubleSide,
  MeshLambertMaterial,
  RingGeometry,
} from 'three';
import { useModel } from '../../../assets/useModel';
import { useGameRuntime } from '../../core/runtime';
import { StaticModel } from '../shared/StaticModel';
import { StaticProps, seededRandom, type PropTransform } from '../shared/StaticProps';
import { LAKE_Y } from './CocoaLake';

const RIM_RADIUS = 14;
const RIM_TOP_Y = -0.6;

/** Snowy crater rim around the lake (gives trees and presents something to stand on). */
function SnowRim() {
  const resources = useMemo(() => {
    const wall = new CylinderGeometry(RIM_RADIUS, RIM_RADIUS, RIM_TOP_Y - LAKE_Y + 0.4, 40, 1, true);
    wall.translate(0, (RIM_TOP_Y + LAKE_Y) / 2 - 0.2, 0);
    const top = new RingGeometry(RIM_RADIUS, 70, 40);
    top.rotateX(-Math.PI / 2);
    top.translate(0, RIM_TOP_Y, 0);
    return {
      wall,
      top,
      wallMaterial: new MeshLambertMaterial({ color: '#d7e8ff', flatShading: true, side: DoubleSide }),
      topMaterial: new MeshLambertMaterial({ color: '#f4f9ff', flatShading: true }),
    };
  }, []);

  useEffect(
    () => () => {
      resources.wall.dispose();
      resources.top.dispose();
      resources.wallMaterial.dispose();
      resources.topMaterial.dispose();
    },
    [resources],
  );

  return (
    <>
      <mesh geometry={resources.wall} material={resources.wallMaterial} />
      <mesh geometry={resources.top} material={resources.topMaterial} />
    </>
  );
}

function ringTransforms(
  count: number,
  rMin: number,
  rMax: number,
  seed: number,
  scaleMin: number,
  scaleMax: number,
): PropTransform[] {
  const rand = seededRandom(seed);
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const radius = rMin + rand() * (rMax - rMin);
    return {
      x: Math.cos(angle) * radius,
      y: RIM_TOP_Y,
      z: Math.sin(angle) * radius,
      rotY: rand() * Math.PI * 2,
      scale: scaleMin + rand() * (scaleMax - scaleMin),
    };
  });
}

/** Festive scenery: trees, presents, candy canes, snow piles. Uses `frosty_decor` when present. */
export function FrostyDecor() {
  const runtime = useGameRuntime();
  const decorModel = useModel('frosty_decor');
  const scale = runtime.quality.decorScale;
  const trees = useMemo(() => ringTransforms(Math.round(22 * scale), 16.5, 30, 11, 0.9, 1.5), [scale]);
  const presents = useMemo(() => ringTransforms(Math.round(8 * scale), 15.3, 18, 22, 1, 1.4), [scale]);
  const canes = useMemo(() => ringTransforms(Math.round(6 * scale), 14.8, 16, 33, 2, 2.6), [scale]);
  const snow = useMemo(() => ringTransforms(Math.round(10 * scale), 15, 24, 44, 1, 2), [scale]);

  if (decorModel) return <StaticModel assetKey="frosty_decor" />;
  return (
    <>
      <SnowRim />
      <StaticProps assetKey="christmas_tree" transforms={trees} />
      <StaticProps assetKey="present_stack" transforms={presents} />
      <StaticProps assetKey="candy_cane" transforms={canes} />
      <StaticProps assetKey="snow_pile" transforms={snow} />
    </>
  );
}
