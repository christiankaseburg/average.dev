import { useMemo } from 'react';
import {
  CANDY_BUMPERS,
  CANDY_CANE_DASH,
  CANDY_CHECKPOINTS,
} from '@average.dev/christmas-party-shared';
import { useGameRuntime } from '../../core/runtime';
import { StaticProps, seededRandom, type PropTransform } from '../shared/StaticProps';
import { getLabelTexture } from '../shared/textures';

const BANK_INNER_X = 9.5;
const BANK_TOP_Y = -1.6;
const COURSE_START_Z = 6;
const COURSE_END_Z = CANDY_CANE_DASH.endZ - 10;
const VOID_Y = -7;
const COURSE_CENTER_Z = (COURSE_START_Z + COURSE_END_Z) / 2;

/** Snowy banks well outside the course (a player cannot reach them when falling off). */
function Banks() {
  const length = COURSE_START_Z - COURSE_END_Z;
  return (
    <>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (BANK_INNER_X + 15), BANK_TOP_Y - 1.5, COURSE_CENTER_Z]}>
          <boxGeometry args={[30, 3, length]} />
          <meshLambertMaterial color="#f6fbff" flatShading />
        </mesh>
      ))}
    </>
  );
}

/** Endless soft snow / dusk void below the course (the kill plane). */
function SnowVoid() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, VOID_Y, COURSE_CENTER_Z]}>
      <planeGeometry args={[500, 500]} />
      <meshBasicMaterial color="#c4d3f0" />
    </mesh>
  );
}

function ArchLabel({ z, text, color }: { z: number; text: string; color: string }) {
  const texture = useMemo(() => getLabelTexture(text, color), [text, color]);
  if (!texture) return null;
  return (
    <>
      <mesh position={[0, 4.6, z + 0.47]}>
        <planeGeometry args={[4.6, 1.15]} />
        <meshBasicMaterial map={texture} />
      </mesh>
      <mesh position={[0, 4.6, z - 0.47]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[4.6, 1.15]} />
        <meshBasicMaterial map={texture} />
      </mesh>
    </>
  );
}

function sideScatter(
  count: number,
  zFrom: number,
  zTo: number,
  xMin: number,
  xMax: number,
  seed: number,
  scaleMin: number,
  scaleMax: number,
): PropTransform[] {
  const rand = seededRandom(seed);
  const out: PropTransform[] = [];
  for (let i = 0; i < count; i += 1) {
    for (const side of [-1, 1]) {
      out.push({
        x: side * (xMin + rand() * (xMax - xMin)),
        y: BANK_TOP_Y,
        z: zFrom + ((zTo - zFrom) * (i + rand() * 0.8)) / count,
        rotY: rand() * Math.PI * 2,
        scale: scaleMin + rand() * (scaleMax - scaleMin),
      });
    }
  }
  return out;
}

function lampTransforms(): PropTransform[] {
  const out: PropTransform[] = [];
  for (let z = 0; z > CANDY_CANE_DASH.endZ + 4; z -= 12) {
    for (const side of [-1, 1]) {
      out.push({ x: side * (BANK_INNER_X + 0.4), y: BANK_TOP_Y, z, rotY: 0, scale: 1 });
    }
  }
  return out;
}

/** Bumper snowmen, start/finish arches, checkpoint flags and the festive scenery. */
export function CourseProps() {
  const runtime = useGameRuntime();
  const scale = runtime.quality.decorScale;

  const bumpers = useMemo<PropTransform[]>(
    () => CANDY_BUMPERS.map((b, i) => ({ x: b.x, y: 0, z: b.z, rotY: i * 0.9, scale: 1 })),
    [],
  );
  const flags = useMemo<PropTransform[]>(
    () =>
      CANDY_CHECKPOINTS.slice(1).flatMap((cp) =>
        [-1, 1].map((side) => ({ x: side * 4.6, y: 0, z: cp.z, rotY: side > 0 ? 0 : Math.PI, scale: 1 })),
      ),
    [],
  );
  const startArch = useMemo<PropTransform[]>(() => [{ x: 0, y: 0, z: 1.8, rotY: 0, scale: 1 }], []);
  const finishArch = useMemo<PropTransform[]>(
    () => [{ x: 0, y: 0, z: CANDY_CANE_DASH.finishZ, rotY: 0, scale: 1 }],
    [],
  );
  const lamps = useMemo(lampTransforms, []);
  const trees = useMemo(
    () => sideScatter(Math.round(24 * scale), 4, COURSE_END_Z, BANK_INNER_X + 2, BANK_INNER_X + 18, 7, 0.9, 1.7),
    [scale],
  );
  const presents = useMemo(
    () => sideScatter(Math.round(5 * scale), 0, CANDY_CANE_DASH.endZ, BANK_INNER_X + 1, BANK_INNER_X + 4, 9, 1, 1.4),
    [scale],
  );
  const canes = useMemo(
    () => sideScatter(Math.round(5 * scale), 0, CANDY_CANE_DASH.endZ, BANK_INNER_X + 0.5, BANK_INNER_X + 1.5, 13, 2, 2.8),
    [scale],
  );
  const snowPiles = useMemo(
    () => sideScatter(Math.round(6 * scale), 0, CANDY_CANE_DASH.endZ, BANK_INNER_X + 1, BANK_INNER_X + 6, 17, 1, 2),
    [scale],
  );

  return (
    <>
      <SnowVoid />
      <Banks />
      <StaticProps assetKey="bumper_snowman" transforms={bumpers} castShadow={runtime.quality.shadows} />
      <StaticProps assetKey="checkpoint_flag" transforms={flags} />
      <StaticProps assetKey="start_arch" transforms={startArch} />
      <StaticProps assetKey="finish_arch" transforms={finishArch} />
      <ArchLabel z={1.8} text="START" color="#2f9e5b" />
      <ArchLabel z={CANDY_CANE_DASH.finishZ} text="FINISH" color="#222a44" />
      <StaticProps assetKey="lamp_post" transforms={lamps} />
      <StaticProps assetKey="christmas_tree" transforms={trees} />
      <StaticProps assetKey="present_stack" transforms={presents} />
      <StaticProps assetKey="candy_cane" transforms={canes} />
      <StaticProps assetKey="snow_pile" transforms={snowPiles} />
    </>
  );
}
