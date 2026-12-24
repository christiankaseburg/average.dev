import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import {
  downhillBoostPads,
  downhillItemBoxes,
  pointAtDownhill,
  type DownhillObstacleKind,
} from '@average.dev/jolly-jammin-shared';
import { useInstancedGroup, useModelParts } from '../../../assets/InstancedGroup';
import { ParticleSystem, makePalette, type BurstConfig } from '../../core/effects/ParticleSystem';
import { useGameRuntime } from '../../core/runtime';
import { getDownhillTrackBundle } from './downhillWorld';

function useScratch() {
  return useMemo(
    () => ({
      matrix: new Matrix4(),
      pos: new Vector3(),
      quat: new Quaternion(),
      euler: new Euler(0, 0, 0, 'YXZ'),
      scale: new Vector3(1, 1, 1),
    }),
    []
  );
}

const OBSTACLE_ASSET: Readonly<Record<DownhillObstacleKind, string>> = {
  tree: 'christmas_tree',
  snow_rock: 'snow_rock',
  snowman: 'bumper_snowman',
  slalom_gate: 'slalom_gate',
};

const DECOR_ASSET = {
  tree: 'christmas_tree',
  house: 'gingerbread_house',
  lamp: 'lamp_post',
  candy: 'candy_cane',
  fence: 'candy_fence',
  present: 'present_stack',
} as const;

interface Transform3D {
  x: number;
  y: number;
  z: number;
  rotY: number;
  rotX?: number;
  scale?: number;
}

function StaticInstanced({
  assetKey,
  items,
  castShadow = false,
}: {
  assetKey: string;
  items: readonly Transform3D[];
  castShadow?: boolean;
}) {
  const parts = useModelParts(assetKey);
  const group = useInstancedGroup(parts, items.length, { castShadow });
  const s = useScratch();

  useLayoutEffect(() => {
    items.forEach((item, i) => {
      s.pos.set(item.x, item.y, item.z);
      s.quat.setFromEuler(s.euler.set(item.rotX ?? 0, item.rotY, 0, 'YXZ'));
      s.scale.setScalar(item.scale ?? 1);
      group.setMatrix(i, s.matrix.compose(s.pos, s.quat, s.scale));
    });
    group.commit();
  }, [group, items, s]);

  if (items.length === 0) return null;
  return <primitive object={group.root} />;
}

/** Ski-jump ramps positioned directly from `SNOWY_PEAK.jumps`, tilted to match the slope grade. */
export function DownhillRamps() {
  const runtime = useGameRuntime();
  const { def, built } = getDownhillTrackBundle();
  const items = useMemo<Transform3D[]>(() => {
    return def.jumps.map((ramp) => {
      const centreS = ramp.s - ramp.length / 2;
      const p = pointAtDownhill(built, centreS, ramp.lateral);
      return {
        x: p.x,
        y: p.y - 0.05,
        z: p.z,
        rotY: p.heading,
        rotX: -p.pitch,
        scale: 1,
      };
    });
  }, [def, built]);
  return <StaticInstanced assetKey="jump_ramp" items={items} castShadow={runtime.quality.shadows} />;
}

/** Static obstacles to dodge (trees, snow rocks, snowmen, slalom gates). */
export function DownhillObstacles() {
  const runtime = useGameRuntime();
  const { def, built } = getDownhillTrackBundle();
  const grouped = useMemo(() => {
    const map: Record<DownhillObstacleKind, Transform3D[]> = {
      tree: [],
      snow_rock: [],
      snowman: [],
      slalom_gate: [],
    };
    for (const o of def.obstacles) {
      const p = pointAtDownhill(built, o.s, o.lateral);
      map[o.kind].push({ x: p.x, y: p.y, z: p.z, rotY: p.heading + Math.PI, scale: 1 });
    }
    return map;
  }, [def, built]);

  const shadow = runtime.quality.shadows;
  return (
    <>
      {(Object.keys(grouped) as DownhillObstacleKind[]).map((kind) => (
        <StaticInstanced key={kind} assetKey={OBSTACLE_ASSET[kind]} items={grouped[kind]} castShadow={shadow} />
      ))}
    </>
  );
}

/** Boost pads tilted cleanly onto the slope surface. */
export function DownhillBoostPads() {
  const { def, built } = getDownhillTrackBundle();
  const items = useMemo<Transform3D[]>(
    () =>
      downhillBoostPads(def, built).map((pad) => ({
        x: pad.x,
        y: pad.y + 0.06,
        z: pad.z,
        rotY: pad.heading,
        rotX: -pad.pitch,
      })),
    [def, built]
  );
  return <StaticInstanced assetKey="boost_pad" items={items} />;
}

/** Spinning `?` item boxes along the downhill course, synced from server entity states. */
export function DownhillItemBoxes() {
  const runtime = useGameRuntime();
  const { def, built } = getDownhillTrackBundle();
  const spawns = useMemo(() => downhillItemBoxes(def, built), [def, built]);
  const parts = useModelParts('item_box');
  const group = useInstancedGroup(parts, spawns.length, { castShadow: runtime.quality.shadows });
  const scales = useRef<number[]>(spawns.map(() => 1));
  const s = useScratch();

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    spawns.forEach((spawn, i) => {
      const sample = runtime.store.transforms.latest(`e:${spawn.id}`);
      const target = sample?.state === 'hidden' ? 0 : 1;
      scales.current[i] += (target - scales.current[i]) * Math.min(1, dt * 9);
      const k = Math.max(0.0001, scales.current[i]);
      s.pos.set(spawn.x, spawn.y + 1.05 + Math.sin(t * 2.4 + i) * 0.14, spawn.z);
      s.quat.setFromEuler(s.euler.set(0.15, t * 1.6 + i, 0.1));
      s.scale.setScalar(k);
      group.setMatrix(i, s.matrix.compose(s.pos, s.quat, s.scale));
    });
    group.commit();
  });

  return <primitive object={group.root} />;
}

function DynamicEntityPool({
  prefix,
  assetKey,
  capacity,
  yOffset,
  spin = 0,
  wobble = false,
}: {
  prefix: string;
  assetKey: string;
  capacity: number;
  yOffset: number;
  spin?: number;
  wobble?: boolean;
}) {
  const runtime = useGameRuntime();
  const parts = useModelParts(assetKey);
  const group = useInstancedGroup(parts, capacity, { castShadow: runtime.quality.shadows });
  const s = useScratch();

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    let used = 0;
    runtime.store.transforms.forEachPrefix(`e:${prefix}`, (_id, sample) => {
      if (used >= capacity) return;
      const rotY = spin ? t * spin + used : sample.rotY;
      const tilt = wobble ? Math.sin(t * 6 + used) * 0.1 : 0;
      s.pos.set(sample.x, sample.y + yOffset, sample.z);
      s.quat.setFromEuler(s.euler.set(tilt, rotY, tilt));
      s.scale.set(1, 1, 1);
      group.setMatrix(used, s.matrix.compose(s.pos, s.quat, s.scale));
      used += 1;
    });
    for (let i = used; i < capacity; i += 1) {
      s.pos.set(0, -100, 0);
      s.quat.identity();
      s.scale.setScalar(0.0001);
      group.setMatrix(i, s.matrix.compose(s.pos, s.quat, s.scale));
    }
    group.commit();
  });

  return <primitive object={group.root} />;
}

export function DownhillDynamicEntities() {
  return (
    <>
      <DynamicEntityPool prefix="haz_" assetKey="sliding_present" capacity={8} yOffset={0.05} wobble />
      <DynamicEntityPool prefix="trap_" assetKey="trap_present" capacity={12} yOffset={0.05} wobble />
      <DynamicEntityPool prefix="ball_" assetKey="snowball" capacity={12} yOffset={0.65} spin={9} />
    </>
  );
}

/** Roadside alpine trees, candy fences, start/finish gates, lamps, and village houses. */
export function DownhillDecor() {
  const { def, built } = getDownhillTrackBundle();
  const { props, startGate, finishArch } = useMemo(() => {
    const map: Record<string, Transform3D[]> = {
      christmas_tree: [],
      gingerbread_house: [],
      lamp_post: [],
      candy_cane: [],
      candy_fence: [],
      present_stack: [],
    };
    let gate: Transform3D | null = null;
    let arch: Transform3D | null = null;

    def.decor.forEach((entry, idx) => {
      if (entry.kind === 'start_gate') {
        const p = pointAtDownhill(built, entry.s, 0);
        gate = { x: p.x, y: p.y, z: p.z, rotY: p.heading + Math.PI };
        return;
      }
      if (entry.kind === 'finish_arch') {
        const p = pointAtDownhill(built, entry.s ?? built.finishS, 0);
        arch = { x: p.x, y: p.y, z: p.z, rotY: p.heading, scale: 1.55 };
        return;
      }
      const sides: readonly (-1 | 1)[] = entry.side === 'both' ? [-1, 1] : entry.side === 'left' ? [-1] : [1];
      const key = DECOR_ASSET[entry.kind];
      for (let s = entry.zone[0]; s <= entry.zone[1]; s += entry.every) {
        for (const side of sides) {
          const jitter = entry.kind === 'tree' ? Math.sin(s * 0.7 + side * 2 + idx) * 2.1 : 0;
          const p = pointAtDownhill(built, s, side * (entry.offset + Math.abs(jitter)));
          const rotY = entry.kind === 'fence' ? p.heading + Math.PI / 2 : p.heading + side * 0.4;
          const scale = entry.kind === 'tree' ? 0.95 + ((s * 13 + idx) % 7) * 0.08 : 1;
          map[key].push({ x: p.x, y: p.y - 0.15, z: p.z, rotY, scale });
        }
      }
    });
    return { props: map, startGate: gate, finishArch: arch };
  }, [def, built]);

  return (
    <>
      {Object.entries(props).map(([key, items]) => (
        <StaticInstanced key={key} assetKey={key} items={items} />
      ))}
      {startGate ? <StaticInstanced assetKey="sleigh_gate" items={[startGate]} /> : null}
      {finishArch ? <StaticInstanced assetKey="finish_arch" items={[finishArch]} /> : null}
    </>
  );
}

const PHYSICS = { gravity: -4.0, drag: 1.4 } as const;
const SNOW_SPRAY: BurstConfig = {
  count: 2,
  speed: [0.4, 1.4],
  up: [0.5, 1.5],
  life: [0.3, 0.55],
  size: [0.18, 0.34],
  palette: makePalette(['#ffffff', '#e4f2fb']),
  radius: 0.38,
  grow: 0.5,
};
const TUCK_SNOW_SPRAY: BurstConfig = {
  count: 4,
  speed: [0.9, 2.5],
  up: [1.0, 2.6],
  life: [0.35, 0.65],
  size: [0.24, 0.44],
  palette: makePalette(['#ffffff', '#d6f1ff', '#9ad7f5']),
  radius: 0.28,
  grow: 0.72,
};
const BOOST_TRAIL: BurstConfig = {
  count: 2,
  speed: [0.2, 0.9],
  up: [0.2, 0.9],
  life: [0.3, 0.6],
  size: [0.2, 0.38],
  palette: makePalette(['#d7263d', '#ffffff', '#ffc933']),
  radius: 0.25,
  grow: 0.35,
};

/** Continuous snow spray behind grounded sleds and candy trails while boosting. */
export function DownhillParticles() {
  const runtime = useGameRuntime();
  const scale = runtime.quality.particleScale;
  const system = useMemo(() => new ParticleSystem(Math.max(60, Math.round(360 * scale)), PHYSICS), [scale]);
  const timers = useMemo(() => new Map<string, number>(), []);

  useEffect(() => () => system.dispose(), [system]);

  useFrame((state, dt) => {
    const frameDt = Math.min(dt, 0.1);
    system.setViewport(state.size.height, state.gl.getPixelRatio(), state.camera);
    runtime.poses.forEach((pose, id) => {
      if (!pose.valid) return;
      const due = (timers.get(id) ?? 0) + frameDt;
      if (due < 0.05) {
        timers.set(id, due);
        return;
      }
      timers.set(id, 0);
      const sin = Math.sin(pose.rotY);
      const cos = Math.cos(pose.rotY);
      const backX = pose.x - sin * 1.1;
      const backZ = pose.z - cos * 1.1;
      const rightX = -cos;
      const rightZ = sin;
      const racer = runtime.store.transforms.latest(`p:${id}`)?.racer;
      if (racer && racer.boostLeft > 0) {
        system.emit(backX, pose.y + 0.45, backZ, BOOST_TRAIL);
      } else if (pose.tucking && pose.grounded) {
        system.emit(backX + rightX * 0.48, pose.y + 0.14, backZ + rightZ * 0.48, TUCK_SNOW_SPRAY);
        system.emit(backX - rightX * 0.48, pose.y + 0.14, backZ - rightZ * 0.48, TUCK_SNOW_SPRAY);
      } else if (pose.grounded && Math.hypot(pose.vx, pose.vz) > 6) {
        system.emit(backX, pose.y + 0.12, backZ, SNOW_SPRAY);
      }
    });
    system.update(frameDt);
  });

  return <primitive object={system.points} />;
}
