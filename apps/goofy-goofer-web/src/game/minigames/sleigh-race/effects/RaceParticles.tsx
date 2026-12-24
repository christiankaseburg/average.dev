import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { ParticleSystem, makePalette, type BurstConfig } from '../../../core/effects/ParticleSystem';
import { useGameRuntime } from '../../../core/runtime';
import { driftStageFor } from './driftShaders';

const PHYSICS = { gravity: -2.8, drag: 1.5 } as const;

const SPARK_YELLOW: BurstConfig = {
  count: 2,
  speed: [0.6, 1.8],
  up: [0.6, 1.8],
  life: [0.22, 0.42],
  size: [0.14, 0.24],
  palette: makePalette(['#ffe600', '#ffd000', '#fff4a3']),
  radius: 0.14,
  grow: 0.35,
};

const SPARK_ORANGE: BurstConfig = {
  count: 3,
  speed: [0.9, 2.4],
  up: [0.8, 2.3],
  life: [0.28, 0.48],
  size: [0.16, 0.28],
  palette: makePalette(['#ff7a00', '#ff2e63', '#ffe600']),
  radius: 0.18,
  grow: 0.4,
};

const SPARK_BLUE: BurstConfig = {
  count: 5,
  speed: [1.2, 3.1],
  up: [1.0, 2.9],
  life: [0.3, 0.55],
  size: [0.18, 0.34],
  palette: makePalette(['#00d4ff', '#3b82f6', '#e0ffff']),
  radius: 0.22,
  grow: 0.45,
};

const DRIFT_SNOW_LIGHT: BurstConfig = {
  count: 1,
  speed: [0.4, 1.2],
  up: [0.45, 1.25],
  life: [0.35, 0.6],
  size: [0.2, 0.34],
  palette: makePalette(['#ffffff', '#e8f4fc']),
  radius: 0.24,
  grow: 0.65,
};

const DRIFT_SNOW_MEDIUM: BurstConfig = {
  count: 3,
  speed: [0.7, 2.1],
  up: [0.9, 2.4],
  life: [0.45, 0.75],
  size: [0.28, 0.48],
  palette: makePalette(['#ffffff', '#eef6fc', '#ffe8bd']),
  radius: 0.34,
  grow: 0.78,
};

const DRIFT_SNOW_HEAVY: BurstConfig = {
  count: 6,
  speed: [1.1, 3.2],
  up: [1.4, 3.4],
  life: [0.5, 0.9],
  size: [0.36, 0.64],
  palette: makePalette(['#ffffff', '#e0f7ff', '#9be7ff']),
  radius: 0.45,
  grow: 0.9,
};

const CANDY_TRAIL: BurstConfig = {
  count: 2,
  speed: [0.2, 0.9],
  up: [0.1, 0.8],
  life: [0.35, 0.7],
  size: [0.18, 0.34],
  palette: makePalette(['#d7263d', '#ffffff', '#ffc933']),
  radius: 0.3,
  grow: 0.4,
};

const SNOW_SPRAY: BurstConfig = {
  count: 1,
  speed: [0.3, 1.2],
  up: [0.4, 1.4],
  life: [0.4, 0.7],
  size: [0.18, 0.3],
  palette: makePalette(['#ffffff', '#e8f2fa']),
  radius: 0.4,
  grow: 0.6,
};

const RUNNER_BACK = 2.4;
const RUNNER_SIDE = 0.55;
/** Seconds between spawns so the stream is steady regardless of frame rate. */
const EMIT_INTERVAL = 0.045;

/**
 * Continuous particle streams for every racer:
 * - 3-stage drift sparks & escalating snow rooster-tail off both rear rails
 *   (yellow + light snow -> orange/hot-pink + heavier snow -> electric blue + heavy snow blast)
 * - Candy trail while boosting and soft snow spray when cruising.
 * One pooled particle system (one draw call) for the whole field.
 */
export function RaceParticles() {
  const runtime = useGameRuntime();
  const scale = runtime.quality.particleScale;
  const system = useMemo(() => new ParticleSystem(Math.max(90, Math.round(640 * scale)), PHYSICS), [scale]);
  const timers = useMemo(() => new Map<string, number>(), []);

  useEffect(() => () => system.dispose(), [system]);

  useFrame((state, dt) => {
    const frameDt = Math.min(dt, 0.1);
    system.setViewport(state.size.height, state.gl.getPixelRatio(), state.camera);
    runtime.poses.forEach((pose, id) => {
      if (!pose.valid) return;
      const racer = runtime.store.transforms.latest(`p:${id}`)?.racer;
      if (!racer && (pose.driftDir ?? 0) === 0) return;
      const due = (timers.get(id) ?? 0) + frameDt;
      if (due < EMIT_INTERVAL) {
        timers.set(id, due);
        return;
      }
      timers.set(id, 0);

      const sin = Math.sin(pose.rotY);
      const cos = Math.cos(pose.rotY);
      const backX = pose.x - sin * RUNNER_BACK;
      const backZ = pose.z - cos * RUNNER_BACK;
      const rightX = -cos;
      const rightZ = sin;
      const speed = Math.hypot(pose.vx, pose.vz);

      const driftDir = pose.driftDir ?? racer?.driftDir ?? 0;
      const driftCharge = pose.driftCharge ?? racer?.driftCharge ?? 0;
      const stage = driftStageFor(driftDir, driftCharge);

      if (stage !== 'none') {
        const sparkCfg = stage === 'blue' ? SPARK_BLUE : stage === 'orange' ? SPARK_ORANGE : SPARK_YELLOW;
        const snowCfg = stage === 'blue' ? DRIFT_SNOW_HEAVY : stage === 'orange' ? DRIFT_SNOW_MEDIUM : DRIFT_SNOW_LIGHT;
        const lx = backX + rightX * RUNNER_SIDE;
        const lz = backZ + rightZ * RUNNER_SIDE;
        const rx = backX - rightX * RUNNER_SIDE;
        const rz = backZ - rightZ * RUNNER_SIDE;
        system.emit(lx, 0.14, lz, sparkCfg);
        system.emit(rx, 0.14, rz, sparkCfg);
        system.emit(lx, 0.18, lz, snowCfg);
        system.emit(rx, 0.18, rz, snowCfg);
      }

      if (racer && racer.boostLeft > 0) system.emit(backX, 0.7, backZ, CANDY_TRAIL);
      else if (stage === 'none' && speed > 6) system.emit(backX, 0.1, backZ, SNOW_SPRAY);
    });
    system.update(frameDt);
  });

  return <primitive object={system.points} />;
}
