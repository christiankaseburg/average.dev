import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { CANDY_PRESENTS, CANDY_SWEEPERS } from '@average.dev/christmas-party-shared';
import { useInstancedGroup, useModelParts } from '../../../assets/InstancedGroup';
import { INTERPOLATION_DELAY } from '../../../state/transformBuffer';
import { useGameRuntime } from '../../core/runtime';

function useComposeScratch() {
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

/**
 * Rotating candy-cane sweepers. `rotY` comes from the server entity (`e:sweeper_N`), rendered
 * ~100 ms in the past like remote players so what you see matches what hits you. The arm lies
 * along ±Z at rotY = 0 (ornament balls at ±armLength), exactly like the shared collider math.
 */
export function Sweepers() {
  const runtime = useGameRuntime();
  const parts = useModelParts('sweeper');
  const group = useInstancedGroup(parts, CANDY_SWEEPERS.length, { castShadow: runtime.quality.shadows });
  const s = useComposeScratch();

  useFrame(() => {
    const renderTime = performance.now() / 1000 - INTERPOLATION_DELAY;
    for (let i = 0; i < CANDY_SWEEPERS.length; i += 1) {
      const cfg = CANDY_SWEEPERS[i];
      const sample = runtime.store.transforms.sample(`e:${cfg.id}`, renderTime);
      s.pos.set(sample?.x ?? cfg.x, 0, sample?.z ?? cfg.z);
      s.quat.setFromEuler(s.euler.set(0, sample?.rotY ?? cfg.phase, 0));
      group.setMatrix(i, s.matrix.compose(s.pos, s.quat, s.scale));
    }
    group.commit();
  });

  return <primitive object={group.root} />;
}

/** Side-to-side sliding presents (`e:present_N`; only x changes, z and size come from layout). */
export function SlidingPresents() {
  const runtime = useGameRuntime();
  const parts = useModelParts('sliding_present');
  const group = useInstancedGroup(parts, CANDY_PRESENTS.length, { castShadow: runtime.quality.shadows });
  const s = useComposeScratch();

  useFrame(() => {
    const renderTime = performance.now() / 1000 - INTERPOLATION_DELAY;
    for (let i = 0; i < CANDY_PRESENTS.length; i += 1) {
      const cfg = CANDY_PRESENTS[i];
      const sample = runtime.store.transforms.sample(`e:${cfg.id}`, renderTime);
      s.pos.set(sample?.x ?? cfg.baseX, 0, cfg.z);
      s.quat.identity();
      group.setMatrix(i, s.matrix.compose(s.pos, s.quat, s.scale));
    }
    group.commit();
  });

  return <primitive object={group.root} />;
}
