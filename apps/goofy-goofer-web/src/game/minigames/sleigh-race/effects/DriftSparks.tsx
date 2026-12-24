import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { PlaneGeometry, type Group, type Mesh } from 'three';
import type { AvatarPose } from '../../../core/poses';
import { VEHICLE_LAYOUT, smoothTo } from '../vehicle/sleighVisualState';
import {
  createDriftSparkMaterial,
  createRailGlowMaterial,
  driftChargeRatio,
} from './driftShaders';

export interface DriftSparksProps {
  pose: AvatarPose;
}

const RAIL_LENGTH = 2.15;
const RAIL_HEIGHT = 0.24;
const RAIL_Z = 0.02;
const RAIL_Y = 0.1;
const RAIL_X = 0.5;

const SPARK_WIDTH = 0.55;
const SPARK_LENGTH = 1.45;

const FADE_IN_RATE = 18;
const FADE_OUT_RATE = 12;

interface RunnerPlumeProps {
  side: -1 | 1;
  position: readonly [number, number, number];
  groupRef: (el: Group | null) => void;
  geometry: PlaneGeometry;
  material: ReturnType<typeof createDriftSparkMaterial>;
}

/** Crossed horizontal + vertical fan planes trailing backward along -Z from a runner tail tip. */
function RunnerPlume({ side, position, groupRef, geometry, material }: RunnerPlumeProps) {
  return (
    <group
      ref={groupRef}
      position={[position[0], position[1], position[2]]}
      rotation={[0.08, side * 0.14, 0]}
      visible={false}
    >
      {/* Vertical fan aligned along runner */}
      <mesh
        geometry={geometry}
        material={material}
        rotation={[-Math.PI / 2, Math.PI / 2, 0]}
        renderOrder={12}
      />
      {/* Horizontal splayed fan near the snow */}
      <mesh
        geometry={geometry}
        material={material}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={12}
      />
      {/* Diagonal cross fan so the flare reads sharply from any chase angle */}
      <mesh
        geometry={geometry}
        material={material}
        rotation={[-Math.PI / 2, Math.PI / 4, 0]}
        renderOrder={12}
      />
    </group>
  );
}

/**
 * Multi-stage drift shader FX mounted on the sleigh chassis:
 * - Animated GLSL energy glow strips hugging both sleigh runners (left & right rails)
 * - Crossed rear spark plumes anchored at `SparkLeft` / `SparkRight`
 * Color ramp: Golden Yellow (0–45%) -> Fiery Orange/Hot Pink (45–99%) -> Electric Blue (100%+ ready!).
 */
export function DriftSparks({ pose }: DriftSparksProps) {
  const sparkGeo = useMemo(() => {
    const g = new PlaneGeometry(SPARK_WIDTH, SPARK_LENGTH, 1, 1);
    // Pivot at vUv.y = 0 (runner tail tip); extend backward along +Y (rotated to -Z in world).
    g.translate(0, SPARK_LENGTH / 2, 0);
    return g;
  }, []);
  const railGeo = useMemo(() => new PlaneGeometry(RAIL_LENGTH, RAIL_HEIGHT, 1, 1), []);
  const sparkMat = useMemo(() => createDriftSparkMaterial(), []);
  const railMat = useMemo(() => createRailGlowMaterial(), []);

  const leftPlume = useRef<Group | null>(null);
  const rightPlume = useRef<Group | null>(null);
  const leftRail = useRef<Mesh | null>(null);
  const rightRail = useRef<Mesh | null>(null);
  const state = useRef({ intensity: 0, charge: 0 });

  useEffect(
    () => () => {
      sparkGeo.dispose();
      railGeo.dispose();
      sparkMat.dispose();
      railMat.dispose();
    },
    [sparkGeo, railGeo, sparkMat, railMat],
  );

  useFrame(({ clock }, dt) => {
    const driftDir = pose.driftDir ?? 0;
    const driftCharge = pose.driftCharge ?? 0;
    const targetIntensity = driftDir !== 0 ? 1 : 0;
    const targetCharge = driftChargeRatio(driftDir, driftCharge);

    const s = state.current;
    s.intensity = smoothTo(
      s.intensity,
      targetIntensity,
      dt,
      targetIntensity > s.intensity ? FADE_IN_RATE : FADE_OUT_RATE,
    );
    s.charge = targetIntensity > 0 ? smoothTo(s.charge, targetCharge, dt, 18) : smoothTo(s.charge, 0, dt, 10);

    const t = clock.elapsedTime;
    sparkMat.uniforms.uTime.value = t;
    sparkMat.uniforms.uIntensity.value = s.intensity;
    sparkMat.uniforms.uCharge.value = s.charge;

    railMat.uniforms.uTime.value = t;
    railMat.uniforms.uIntensity.value = s.intensity;
    railMat.uniforms.uCharge.value = s.charge;

    const visible = s.intensity > 0.02;
    const stageScale = s.charge >= 1 ? 1.45 : s.charge >= 0.45 ? 1.05 : 0.72;
    // Slight emphasis on the outside runner of the drift turn (left runner when drifting right, etc.).
    const leftBias = driftDir > 0 ? 1.18 : 0.9;
    const rightBias = driftDir < 0 ? 1.18 : 0.9;

    if (leftPlume.current) {
      leftPlume.current.visible = visible;
      const sc = stageScale * leftBias;
      leftPlume.current.scale.set(sc, sc, sc);
    }
    if (rightPlume.current) {
      rightPlume.current.visible = visible;
      const sc = stageScale * rightBias;
      rightPlume.current.scale.set(sc, sc, sc);
    }
    const railScaleY = s.charge >= 1 ? 1.45 : s.charge >= 0.45 ? 1.18 : 0.95;
    if (leftRail.current) {
      leftRail.current.visible = visible;
      leftRail.current.scale.set(1, railScaleY, 1);
    }
    if (rightRail.current) {
      rightRail.current.visible = visible;
      rightRail.current.scale.set(1, railScaleY, 1);
    }
  });

  return (
    <group>
      {/* Glowing energy strips running along both sleigh rails */}
      <mesh
        ref={leftRail}
        position={[-RAIL_X, RAIL_Y, RAIL_Z]}
        rotation={[0, Math.PI / 2, 0]}
        geometry={railGeo}
        material={railMat}
        visible={false}
        renderOrder={11}
      />
      <mesh
        ref={rightRail}
        position={[RAIL_X, RAIL_Y, RAIL_Z]}
        rotation={[0, Math.PI / 2, 0]}
        geometry={railGeo}
        material={railMat}
        visible={false}
        renderOrder={11}
      />

      {/* Crossed rear runner spark plumes */}
      <RunnerPlume
        side={-1}
        position={VEHICLE_LAYOUT.sparkLeft}
        groupRef={(el) => {
          leftPlume.current = el;
        }}
        geometry={sparkGeo}
        material={sparkMat}
      />
      <RunnerPlume
        side={1}
        position={VEHICLE_LAYOUT.sparkRight}
        groupRef={(el) => {
          rightPlume.current = el;
        }}
        geometry={sparkGeo}
        material={sparkMat}
      />
    </group>
  );
}
