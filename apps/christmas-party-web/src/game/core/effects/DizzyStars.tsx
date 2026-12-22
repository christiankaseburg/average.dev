import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  ExtrudeGeometry,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  Shape,
  type BufferGeometry,
} from 'three';
import type { EffectProps } from './effectTypes';

const STARS_PER_PLAYER = 3;
const ORBIT_RADIUS = 0.36;
const HEAD_HEIGHT = 1.55;
/** How long the stars show after a `knockdown` event even before the server anim catches up. */
export const DIZZY_EVENT_SECONDS = 1.2;

export function createStarGeometry(outer = 0.14, inner = 0.065): BufferGeometry {
  const shape = new Shape();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false });
  geometry.translate(0, 0, -0.025);
  return geometry;
}

/** 3 gold stars orbiting above the head of every knocked-down player (one instanced draw). */
export function DizzyStars({ runtime, playerIds }: EffectProps) {
  const count = Math.max(1, playerIds.length) * STARS_PER_PLAYER;
  const resources = useMemo(() => {
    const geometry = createStarGeometry();
    const material = new MeshBasicMaterial({ color: '#ffd23f', fog: false });
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    return { geometry, material, mesh };
  }, [count]);
  const dummy = useMemo(() => new Object3D(), []);
  const showUntil = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const off = runtime.emitter.on('dizzy_stars', (t) => {
      if (t.targetId) showUntil.current.set(t.targetId, performance.now() / 1000 + DIZZY_EVENT_SECONDS);
    });
    return off;
  }, [runtime]);

  useEffect(
    () => () => {
      resources.mesh.dispose();
      resources.geometry.dispose();
      resources.material.dispose();
    },
    [resources],
  );

  useFrame(({ clock }) => {
    const now = performance.now() / 1000;
    const t = clock.elapsedTime;
    for (let p = 0; p < playerIds.length; p += 1) {
      const id = playerIds[p];
      const pose = runtime.poses.get(id);
      const until = showUntil.current.get(id) ?? 0;
      const visible = Boolean(pose?.valid) && (pose?.anim === 'knocked' || now < until);
      for (let s = 0; s < STARS_PER_PLAYER; s += 1) {
        const index = p * STARS_PER_PLAYER + s;
        if (!pose || !visible) {
          dummy.position.set(0, -50, 0);
          dummy.scale.setScalar(0);
        } else {
          const angle = t * 5 + (s * Math.PI * 2) / STARS_PER_PLAYER;
          dummy.position.set(
            pose.x + Math.cos(angle) * ORBIT_RADIUS,
            pose.y + HEAD_HEIGHT + Math.sin(t * 6 + s) * 0.05,
            pose.z + Math.sin(angle) * ORBIT_RADIUS,
          );
          dummy.scale.setScalar(1);
          dummy.rotation.set(0, t * 4 + s, 0);
        }
        dummy.updateMatrix();
        resources.mesh.setMatrixAt(index, dummy.matrix);
      }
    }
    resources.mesh.instanceMatrix.needsUpdate = true;
  });

  return <primitive object={resources.mesh} />;
}
