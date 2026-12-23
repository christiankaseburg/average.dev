import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group, Mesh, Object3D } from 'three';
import { angleDiff, projectOnDownhill } from '@average.dev/christmas-party-shared';
import { cloneModelScene, useModel } from '../../../assets/useModel';
import { CharacterModel } from '../../core/avatars/CharacterModel';
import { useGameRuntime } from '../../core/runtime';
import type { AvatarBodyProps } from '../ClientMinigameModule';
import { StatusAuras } from '../sleigh-race/effects/StatusAuras';
import { leanFromYawRate, smoothTo, spinAngle } from '../sleigh-race/vehicle/sleighVisualState';
import { getDownhillTrackBundle } from './downhillWorld';

/** Matches the `Seat` empty in `build_downhill_sleigh.py` (Blender (0, 0.15, 0.42) → glTF). */
export const DOWNHILL_SLED_LAYOUT = {
  seat: [0, 0.42, -0.15],
  auraCentre: [0, 0.85, 0],
  auraScale: [1.35, 1.2, 2.3],
} as const;

function enableShadows(root: Object3D, castShadow: boolean): void {
  root.traverse((child) => {
    const mesh = child as Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = castShadow;
      mesh.frustumCulled = false;
    }
  });
}

function PlaceholderDownhillSled() {
  return (
    <group>
      <mesh position={[0, 0.3, 0]}>
        <boxGeometry args={[1.1, 0.16, 2.1]} />
        <meshLambertMaterial color="#a8703a" flatShading />
      </mesh>
      <mesh position={[0, 0.38, -0.15]}>
        <boxGeometry args={[0.9, 0.1, 1.1]} />
        <meshLambertMaterial color="#fff3e0" flatShading />
      </mesh>
      {[-0.48, 0.48].map((x) => (
        <mesh key={x} position={[x, 0.08, 0.05]}>
          <boxGeometry args={[0.1, 0.1, 2.2]} />
          <meshLambertMaterial color="#ffc933" flatShading />
        </mesh>
      ))}
    </group>
  );
}

/** Computes target pitch rotation (around local +X) from slope grade and airtime state. */
export function downhillPitchFor(slope: number, grounded: boolean, anim: string): number {
  const basePitch = Math.atan(-slope);
  if (grounded) return basePitch;
  if (anim === 'jump') return basePitch - 0.24;
  if (anim === 'fall') return basePitch + 0.18;
  return basePitch;
}

/**
 * Downhill sled vehicle: no reindeer — the chosen character sits right on top of the wooden
 * toboggan using the shared `Sit` / `SitSpin` / `SitCheer` clips and reuses `StatusAuras`.
 */
export function DownhillSledVehicle({ sessionId, modelKey, pose, castShadow }: AvatarBodyProps) {
  const runtime = useGameRuntime();
  const bodyRef = useRef<Group>(null);
  const motion = useRef({ prevRot: 0, yawRate: 0, pitch: 0, initialized: false });
  const sledModel = useModel('downhill_sled');
  const sledRoot = useMemo(() => {
    if (!sledModel) return null;
    const root = cloneModelScene(sledModel);
    enableShadows(root, castShadow);
    return root;
  }, [sledModel, castShadow]);

  useFrame((_, dt) => {
    const group = bodyRef.current;
    if (!group) return;
    const { built } = getDownhillTrackBundle();
    const m = motion.current;
    if (!m.initialized) {
      m.prevRot = pose.rotY;
      m.initialized = true;
    }
    const delta = angleDiff(m.prevRot, pose.rotY);
    m.prevRot = pose.rotY;
    m.yawRate = smoothTo(m.yawRate, dt > 0 ? delta / dt : 0, dt, 10);

    const proj = projectOnDownhill(built, pose.x, pose.z);
    const slope = built.slope[proj.index] ?? 0;
    const targetPitch = downhillPitchFor(slope, pose.grounded, pose.anim);
    m.pitch = smoothTo(m.pitch, targetPitch, dt, 9);

    const racer = runtime.store.transforms.latest(`p:${sessionId}`)?.racer;
    const speedScale = Math.min(1, Math.hypot(pose.vx, pose.vz) / 12);
    group.rotation.x = m.pitch;
    group.rotation.z = leanFromYawRate(m.yawRate) * speedScale;
    group.rotation.y = spinAngle(racer?.spinLeft ?? 0);
  });

  const [seatX, seatY, seatZ] = DOWNHILL_SLED_LAYOUT.seat;
  return (
    <group ref={bodyRef}>
      {sledRoot ? <primitive object={sledRoot} /> : <PlaceholderDownhillSled />}
      <group position={[seatX, seatY, seatZ]}>
        <CharacterModel modelKey={modelKey} pose={pose} castShadow={castShadow} seated />
      </group>
      <StatusAuras
        sessionId={sessionId}
        centre={DOWNHILL_SLED_LAYOUT.auraCentre}
        scale={DOWNHILL_SLED_LAYOUT.auraScale}
      />
    </group>
  );
}
