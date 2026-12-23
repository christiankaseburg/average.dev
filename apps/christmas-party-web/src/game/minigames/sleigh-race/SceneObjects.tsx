import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { sleighBoostPads, sleighItemBoxes } from '@average.dev/christmas-party-shared';
import { useInstancedGroup, useModelParts } from '../../../assets/InstancedGroup';
import { useGameRuntime } from '../../core/runtime';
import { getSleighTrackBundle } from './sleighWorld';

function useScratch() {
  return useMemo(
    () => ({
      matrix: new Matrix4(),
      pos: new Vector3(),
      quat: new Quaternion(),
      euler: new Euler(),
      scale: new Vector3(1, 1, 1),
    }),
    [],
  );
}

const BOX_POP_RATE = 9;

/** Spinning, bobbing present boxes. Visibility comes from the server entity state. */
export function ItemBoxes() {
  const runtime = useGameRuntime();
  const { def, built } = getSleighTrackBundle();
  const spawns = useMemo(() => sleighItemBoxes(def, built), [def, built]);
  const parts = useModelParts('item_box');
  const group = useInstancedGroup(parts, spawns.length, { castShadow: runtime.quality.shadows });
  const scales = useRef<number[]>(spawns.map(() => 1));
  const s = useScratch();

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    spawns.forEach((spawn, i) => {
      const sample = runtime.store.transforms.latest(`e:${spawn.id}`);
      const target = sample?.state === 'hidden' ? 0 : 1;
      scales.current[i] += (target - scales.current[i]) * Math.min(1, dt * BOX_POP_RATE);
      const k = Math.max(0.0001, scales.current[i]);
      s.pos.set(spawn.x, 1.0 + Math.sin(t * 2.2 + i) * 0.14, spawn.z);
      s.quat.setFromEuler(s.euler.set(0.15, t * 1.6 + i, 0.1));
      s.scale.setScalar(k);
      group.setMatrix(i, s.matrix.compose(s.pos, s.quat, s.scale));
    });
    group.commit();
  });

  return <primitive object={group.root} />;
}

/** Candy-striped boost pads (static, from the track definition). */
export function BoostPads() {
  const { def, built } = getSleighTrackBundle();
  const pads = useMemo(() => sleighBoostPads(def, built), [def, built]);
  const parts = useModelParts('boost_pad');
  const group = useInstancedGroup(parts, pads.length);
  const s = useScratch();

  useLayoutEffect(() => {
    pads.forEach((pad, i) => {
      s.pos.set(pad.x, 0.04, pad.z);
      s.quat.setFromEuler(s.euler.set(0, pad.heading, 0));
      s.scale.set(1, 1, 1);
      group.setMatrix(i, s.matrix.compose(s.pos, s.quat, s.scale));
    });
    group.commit();
  }, [group, pads, s]);

  return <primitive object={group.root} />;
}

interface EntityInstancesProps {
  /** Entity id prefix without the `e:` namespace, e.g. `trap_`. */
  prefix: string;
  assetKey: string;
  capacity: number;
  y: number;
  /** Radians per second around Y (0 = follow the entity's rotY). */
  spin?: number;
  wobble?: boolean;
}

/** A pool of instanced meshes that mirrors server entities whose id starts with `prefix`. */
function EntityInstances({ prefix, assetKey, capacity, y, spin = 0, wobble = false }: EntityInstancesProps) {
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
      const tilt = wobble ? Math.sin(t * 6 + used) * 0.12 : 0;
      s.pos.set(sample.x, y + (wobble ? Math.abs(Math.sin(t * 3 + used)) * 0.08 : 0), sample.z);
      s.quat.setFromEuler(s.euler.set(tilt, rotY, tilt));
      s.scale.set(1, 1, 1);
      group.setMatrix(used, s.matrix.compose(s.pos, s.quat, s.scale));
      used += 1;
    });
    for (let i = used; i < capacity; i += 1) {
      s.pos.set(0, -50, 0);
      s.quat.identity();
      s.scale.setScalar(0.0001);
      group.setMatrix(i, s.matrix.compose(s.pos, s.quat, s.scale));
    }
    group.commit();
  });

  return <primitive object={group.root} />;
}

/** Dropped present traps and flying snowballs. */
export function Projectiles() {
  return (
    <>
      <EntityInstances prefix="trap_" assetKey="trap_present" capacity={12} y={0.05} wobble />
      <EntityInstances prefix="ball_" assetKey="snowball" capacity={12} y={0.7} spin={9} />
    </>
  );
}
