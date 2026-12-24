import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { SphereGeometry, type Mesh, type ShaderMaterial } from 'three';
import { SLEIGH } from '@average.dev/goofy-goofer-shared';
import type { AvatarPose } from '../../../core/poses';
import { useGameRuntime } from '../../../core/runtime';
import { VEHICLE_LAYOUT, smoothTo } from '../vehicle/sleighVisualState';
import { createShellMaterial, type ShellKind } from './shellShaders';

interface ShellState {
  kind: ShellKind;
  /** Extra scale on top of the aura size so the shells never z-fight. */
  scale: number;
}

const SHELLS: readonly ShellState[] = [
  { kind: 'boost', scale: 1.0 },
  { kind: 'gold', scale: 1.1 },
  { kind: 'shield', scale: 1.25 },
  { kind: 'driftReady', scale: 1.04 },
];

const FADE_RATE = 10;

export interface StatusAurasProps {
  sessionId: string;
  pose?: AvatarPose;
  centre?: readonly [number, number, number];
  scale?: readonly [number, number, number];
}

/**
 * Shader shells around a sleigh/sled: the candy boost aura, the golden-bell shimmer, the icy
 * shield bubble, and the electric-blue rim glow when a drift mini-turbo is ready.
 */
export function StatusAuras({
  sessionId,
  pose,
  centre = VEHICLE_LAYOUT.auraCentre,
  scale = VEHICLE_LAYOUT.auraScale,
}: StatusAurasProps) {
  const runtime = useGameRuntime();
  const geometry = useMemo(() => new SphereGeometry(1, 20, 14), []);
  const materials = useMemo(() => SHELLS.map((s) => createShellMaterial(s.kind)), []);
  const meshes = useRef<(Mesh | null)[]>([]);
  const levels = useRef<number[]>(SHELLS.map(() => 0));

  useEffect(
    () => () => {
      geometry.dispose();
      materials.forEach((m) => m.dispose());
    },
    [geometry, materials],
  );

  useFrame(({ clock }, dt) => {
    const racer = runtime.store.transforms.latest(`p:${sessionId}`)?.racer;
    const driftDir = pose?.driftDir ?? racer?.driftDir ?? 0;
    const driftCharge = pose?.driftCharge ?? racer?.driftCharge ?? 0;
    const driftReady = driftDir !== 0 && driftCharge >= SLEIGH.driftChargeSeconds;
    const targets = [
      racer && racer.boostLeft > 0 ? 1 : 0,
      racer && racer.bellLeft > 0 ? 1 : 0,
      racer && racer.shieldLeft > 0 ? 1 : 0,
      driftReady ? 1 : 0,
    ];
    const t = clock.elapsedTime;
    for (let i = 0; i < SHELLS.length; i += 1) {
      const level = smoothTo(levels.current[i], targets[i], dt, FADE_RATE);
      levels.current[i] = level;
      const material = materials[i] as ShaderMaterial;
      material.uniforms.uIntensity.value = level;
      material.uniforms.uTime.value = t;
      const mesh = meshes.current[i];
      if (!mesh) continue;
      mesh.visible = level > 0.02;
      const pulse = SHELLS[i].kind === 'shield' ? 1 + Math.sin(t * 3) * 0.02 : 1;
      mesh.scale.set(
        scale[0] * SHELLS[i].scale * pulse,
        scale[1] * SHELLS[i].scale * pulse,
        scale[2] * SHELLS[i].scale * pulse,
      );
    }
  });

  return (
    <group position={[centre[0], centre[1], centre[2]]}>
      {SHELLS.map((shell, i) => (
        <mesh
          key={shell.kind}
          ref={(m) => {
            meshes.current[i] = m;
          }}
          geometry={geometry}
          material={materials[i]}
          visible={false}
          renderOrder={10 + i}
        />
      ))}
    </group>
  );
}
