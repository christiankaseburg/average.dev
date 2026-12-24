import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { ShaderMaterial } from 'three';
import { useGameRuntime } from '../../../core/runtime';
import { smoothTo } from '../vehicle/sleighVisualState';
import { SPEED_LINES_FRAGMENT, SPEED_LINES_VERTEX } from './shellShaders';

/**
 * Full-screen radial speed streaks for the LOCAL player while boosting. A clip-space quad drawn
 * last with no depth test, so it needs no camera attachment.
 */
export function SpeedLines() {
  const runtime = useGameRuntime();
  const material = useRef<ShaderMaterial>(null);
  const level = useRef(0);
  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uIntensity: { value: 0 }, uAspect: { value: 1 } }),
    [],
  );

  useEffect(
    () => () => {
      material.current?.dispose();
    },
    [],
  );

  useFrame(({ clock, size }, dt) => {
    const selfId = runtime.store.getSnapshot().selfSessionId;
    const racer = runtime.store.transforms.latest(`p:${selfId}`)?.racer;
    const pose = runtime.poses.get(selfId);
    const target = racer && racer.boostLeft > 0 ? 1 : pose?.tucking ? 0.5 : 0;
    level.current = smoothTo(level.current, target, dt, target > level.current ? 14 : 6);
    uniforms.uIntensity.value = level.current;
    uniforms.uTime.value = clock.elapsedTime;
    uniforms.uAspect.value = size.width / Math.max(1, size.height);
  });

  return (
    <mesh frustumCulled={false} renderOrder={999}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        ref={material}
        vertexShader={SPEED_LINES_VERTEX}
        fragmentShader={SPEED_LINES_FRAGMENT}
        uniforms={uniforms}
        transparent
        depthTest={false}
        depthWrite={false}
        fog={false}
      />
    </mesh>
  );
}
