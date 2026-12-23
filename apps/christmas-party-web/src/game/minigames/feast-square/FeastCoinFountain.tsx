import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { PlaneGeometry, type Mesh } from 'three';
import type { GameEvent } from '@average.dev/christmas-party-shared';
import { useGameRuntime } from '../../core/runtime';
import {
  createPointsPopupMaterial,
  disposePointsTextures,
  extractLocalCoinGain,
  getPointsLabelTexture,
} from './coinShader';

const MAX_POPUPS = 12;
const POPUP_LIFE_SECONDS = 0.95;

interface PopupSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  age: number;
  baseScale: number;
}

function createSlot(): PopupSlot {
  return {
    active: false,
    x: 0,
    y: -20,
    z: 0,
    vx: 0,
    vy: 0,
    age: 0,
    baseScale: 1,
  };
}

/**
 * Local-player-only floating `+{points}` shader popups. Rises brightly above the local player
 * whenever they consume a treat or swallow a rival in Feast Square.
 */
export function FeastCoinFountain() {
  const runtime = useGameRuntime();
  const meshRefs = useRef<(Mesh | null)[]>([]);
  const cursorRef = useRef(0);
  const slotsRef = useRef<PopupSlot[]>(Array.from({ length: MAX_POPUPS }, createSlot));

  const geometry = useMemo(() => new PlaneGeometry(1.5, 0.75), []);
  const materials = useMemo(
    () => Array.from({ length: MAX_POPUPS }, () => createPointsPopupMaterial()),
    [],
  );

  useEffect(
    () => () => {
      geometry.dispose();
      materials.forEach((m) => m.dispose());
      disposePointsTextures();
    },
    [geometry, materials],
  );

  useEffect(() => {
    const off = runtime.store.onGameEvent((event: GameEvent) => {
      const selfId = runtime.store.getSnapshot().selfSessionId;
      const gain = extractLocalCoinGain(event, selfId);
      if (gain <= 0) return;

      const idx = cursorRef.current % MAX_POPUPS;
      cursorRef.current += 1;
      const slot = slotsRef.current[idx];
      const material = materials[idx];
      const texture = getPointsLabelTexture(gain);
      if (!texture) return;

      const pose = runtime.poses.get(selfId);
      const bx = pose?.valid ? pose.x : event.type === 'feast_eat_item' ? event.eaterX : 0;
      const bz = pose?.valid ? pose.z : event.type === 'feast_eat_item' ? event.eaterZ : 0;
      const playerScale = pose?.valid ? Math.max(1, pose.scale || 1) : 1;
      const by = (pose?.valid ? pose.y : 0) + 1.45 * playerScale;
      const jitterX = ((idx % 3) - 1) * 0.45;

      slot.active = true;
      slot.x = bx + jitterX;
      slot.y = by;
      slot.z = bz;
      slot.vx = jitterX * 0.35;
      slot.vy = 2.6;
      slot.age = 0;
      slot.baseScale = (gain >= 25 ? 1.55 : gain >= 10 ? 1.32 : gain >= 4 ? 1.15 : 1.0) * Math.min(1.4, 0.9 + playerScale * 0.15);

      material.uniforms.uMap.value = texture;
      material.uniforms.uAlpha.value = 1;
    });
    return off;
  }, [runtime, materials]);

  useFrame(({ clock }, dt) => {
    const clampedDt = Math.min(dt, 0.1);
    const time = clock.elapsedTime;
    const slots = slotsRef.current;

    for (let i = 0; i < MAX_POPUPS; i += 1) {
      const slot = slots[i];
      const mesh = meshRefs.current[i];
      const mat = materials[i];
      if (!mesh) continue;
      if (!slot.active) {
        mesh.visible = false;
        continue;
      }
      slot.age += clampedDt;
      if (slot.age >= POPUP_LIFE_SECONDS) {
        slot.active = false;
        mesh.visible = false;
        mat.uniforms.uAlpha.value = 0;
        continue;
      }

      slot.x += slot.vx * clampedDt;
      slot.y += slot.vy * clampedDt;
      slot.vy *= Math.exp(-1.6 * clampedDt);

      const t = slot.age / POPUP_LIFE_SECONDS;
      const alpha = t < 0.65 ? 1 : Math.max(0, 1 - (t - 0.65) / 0.35);
      const pop = t < 0.16 ? 0.5 + (t / 0.16) * 0.66 : 1.16 - (t - 0.16) * 0.2;

      mesh.visible = true;
      mesh.position.set(slot.x, slot.y, slot.z);
      mesh.scale.setScalar(slot.baseScale * Math.max(0.1, pop));
      mat.uniforms.uTime.value = time;
      mat.uniforms.uAlpha.value = alpha;
    }
  });

  return (
    <group>
      {materials.map((material, i) => (
        <mesh
          key={i}
          ref={(m) => {
            meshRefs.current[i] = m;
          }}
          geometry={geometry}
          material={material}
          visible={false}
          frustumCulled={false}
          renderOrder={25}
        />
      ))}
    </group>
  );
}
