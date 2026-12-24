import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, DoubleSide, PlaneGeometry, ShaderMaterial, type Group, type Mesh, type Object3D } from 'three';
import { angleDiff, projectOnDownhill } from '@average.dev/goofy-goofer-shared';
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

const TUCK_WIND_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TUCK_WIND_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  varying vec2 vUv;
  void main() {
    float band = 1.0 - abs(vUv.y - 0.5) * 2.0;
    float edge = smoothstep(0.0, 0.75, band);
    float ends = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
    float streak = smoothstep(0.32, 0.92, sin(vUv.x * 16.0 - uTime * 22.0) * 0.5 + 0.5);
    float alpha = edge * ends * (0.28 + 0.72 * streak) * uIntensity * 0.85;
    if (alpha < 0.02) discard;
    vec3 col = mix(vec3(0.72, 0.93, 1.0), vec3(1.0, 1.0, 1.0), streak);
    gl_FragColor = vec4(col, alpha);
  }
`;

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

export interface TuckTransform {
  offsetY: number;
  pitchX: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
}

/** Pure helper computing the rider's aerodynamic crouch and squash-stretch for `tuck` in `[0, 1]`. */
export function tuckRiderTransform(tuck: number): TuckTransform {
  const t = Math.max(0, Math.min(1, tuck));
  return {
    offsetY: t === 0 ? 0 : -0.22 * t,
    pitchX: 0.58 * t,
    scaleX: 1 + 0.06 * t,
    scaleY: 1 - 0.14 * t,
    scaleZ: 1 + 0.12 * t,
  };
}

/**
 * Downhill sled vehicle: no reindeer — the chosen character sits right on top of the wooden
 * toboggan using the shared `Sit` / `SitSpin` / `SitCheer` clips, ducks forward into an aero
 * crouch with slipstream wind streaks when holding Tuck, and reuses `StatusAuras`.
 */
export function DownhillSledVehicle({ sessionId, modelKey, pose, castShadow }: AvatarBodyProps) {
  const runtime = useGameRuntime();
  const bodyRef = useRef<Group>(null);
  const riderRef = useRef<Group>(null);
  const windLeftRef = useRef<Mesh>(null);
  const windRightRef = useRef<Mesh>(null);
  const motion = useRef({ prevRot: 0, yawRate: 0, pitch: 0, tuck: 0, initialized: false });
  const sledModel = useModel('downhill_sled');
  const sledRoot = useMemo(() => {
    if (!sledModel) return null;
    const root = cloneModelScene(sledModel);
    enableShadows(root, castShadow);
    return root;
  }, [sledModel, castShadow]);

  const windGeo = useMemo(() => new PlaneGeometry(2.1, 0.28, 1, 1), []);
  const windMat = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: TUCK_WIND_VERTEX,
        fragmentShader: TUCK_WIND_FRAGMENT,
        uniforms: { uTime: { value: 0 }, uIntensity: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        fog: false,
      }),
    [],
  );

  useEffect(
    () => () => {
      windGeo.dispose();
      windMat.dispose();
    },
    [windGeo, windMat],
  );

  useFrame(({ clock }, dt) => {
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
    m.tuck = smoothTo(m.tuck, pose.tucking ? 1 : 0, dt, 14);

    const racer = runtime.store.transforms.latest(`p:${sessionId}`)?.racer;
    const speedScale = Math.min(1, Math.hypot(pose.vx, pose.vz) / 12);
    group.position.y = -m.tuck * 0.05;
    group.rotation.x = m.pitch + m.tuck * 0.07;
    group.rotation.z = leanFromYawRate(m.yawRate) * speedScale;
    group.rotation.y = spinAngle(racer?.spinLeft ?? 0);

    if (riderRef.current) {
      const tr = tuckRiderTransform(m.tuck);
      riderRef.current.position.y = DOWNHILL_SLED_LAYOUT.seat[1] + tr.offsetY;
      riderRef.current.rotation.x = tr.pitchX;
      riderRef.current.scale.set(tr.scaleX, tr.scaleY, tr.scaleZ);
    }

    windMat.uniforms.uTime.value = clock.elapsedTime;
    windMat.uniforms.uIntensity.value = m.tuck;
    const showWind = m.tuck > 0.04;
    if (windLeftRef.current) windLeftRef.current.visible = showWind;
    if (windRightRef.current) windRightRef.current.visible = showWind;
  });

  const [seatX, seatY, seatZ] = DOWNHILL_SLED_LAYOUT.seat;
  return (
    <group ref={bodyRef}>
      {sledRoot ? <primitive object={sledRoot} /> : <PlaceholderDownhillSled />}
      <group ref={riderRef} position={[seatX, seatY, seatZ]}>
        <CharacterModel modelKey={modelKey} pose={pose} castShadow={castShadow} seated />
      </group>
      <mesh
        ref={windLeftRef}
        position={[-0.72, 0.55, -0.35]}
        rotation={[0, Math.PI / 2, 0]}
        geometry={windGeo}
        material={windMat}
        visible={false}
        renderOrder={11}
      />
      <mesh
        ref={windRightRef}
        position={[0.72, 0.55, -0.35]}
        rotation={[0, Math.PI / 2, 0]}
        geometry={windGeo}
        material={windMat}
        visible={false}
        renderOrder={11}
      />
      <StatusAuras
        sessionId={sessionId}
        pose={pose}
        centre={DOWNHILL_SLED_LAYOUT.auraCentre}
        scale={DOWNHILL_SLED_LAYOUT.auraScale}
      />
    </group>
  );
}
