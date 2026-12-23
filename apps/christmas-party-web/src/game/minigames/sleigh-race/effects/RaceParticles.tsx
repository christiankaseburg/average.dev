import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { ParticleSystem, makePalette, type BurstConfig } from '../../../core/effects/ParticleSystem';
import { useGameRuntime } from '../../../core/runtime';

const PHYSICS = { gravity: -2.5, drag: 1.6 } as const;

const SPARK_WHITE: BurstConfig = {
  count: 2,
  speed: [0.4, 1.4],
  up: [0.5, 1.6],
  life: [0.25, 0.45],
  size: [0.1, 0.18],
  palette: makePalette(['#ffffff', '#ffe9a8']),
  radius: 0.12,
  grow: 0.3,
};

const SPARK_BLUE: BurstConfig = {
  ...SPARK_WHITE,
  count: 3,
  palette: makePalette(['#4fb6ec', '#9ad7f5', '#ffffff']),
  size: [0.12, 0.22],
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

const RUNNER_BACK = 1.5;
const RUNNER_SIDE = 0.7;
/** Seconds between spawns so the stream is steady regardless of frame rate. */
const EMIT_INTERVAL = 0.045;

/**
 * Continuous particle streams for every racer: drift sparks off the runners (white, blue when the
 * mini-turbo is charged), a candy trail while boosting and a little snow spray when driving.
 * One pooled particle system (one draw call) for the whole field.
 */
export function RaceParticles() {
  const runtime = useGameRuntime();
  const scale = runtime.quality.particleScale;
  const system = useMemo(() => new ParticleSystem(Math.max(60, Math.round(420 * scale)), PHYSICS), [scale]);
  const timers = useMemo(() => new Map<string, number>(), []);

  useEffect(() => () => system.dispose(), [system]);

  useFrame((state, dt) => {
    const frameDt = Math.min(dt, 0.1);
    system.setViewport(state.size.height, state.gl.getPixelRatio(), state.camera);
    runtime.poses.forEach((pose, id) => {
      if (!pose.valid) return;
      const racer = runtime.store.transforms.latest(`p:${id}`)?.racer;
      if (!racer) return;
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

      if (racer.driftDir !== 0) {
        const config = racer.driftCharge >= 0.9 ? SPARK_BLUE : SPARK_WHITE;
        system.emit(backX + rightX * RUNNER_SIDE, 0.1, backZ + rightZ * RUNNER_SIDE, config);
        system.emit(backX - rightX * RUNNER_SIDE, 0.1, backZ - rightZ * RUNNER_SIDE, config);
      }
      if (racer.boostLeft > 0) system.emit(backX, 0.7, backZ, CANDY_TRAIL);
      else if (speed > 6) system.emit(backX, 0.1, backZ, SNOW_SPRAY);
    });
    system.update(frameDt);
  });

  return <primitive object={system.points} />;
}
