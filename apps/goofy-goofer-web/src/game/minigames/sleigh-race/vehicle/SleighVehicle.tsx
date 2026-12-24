import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AnimationMixer,
  LoopRepeat,
  type AnimationAction,
  type Group,
  type Mesh,
  type Object3D,
} from 'three';
import { angleDiff } from '@average.dev/goofy-goofer-shared';
import { cloneModelScene, useModel, type LoadedModel } from '../../../../assets/useModel';
import { CharacterModel } from '../../../core/avatars/CharacterModel';
import type { AvatarPose } from '../../../core/poses';
import { useGameRuntime } from '../../../core/runtime';
import type { AvatarBodyProps } from '../../ClientMinigameModule';
import { DriftSparks } from '../effects/DriftSparks';
import { StatusAuras } from '../effects/StatusAuras';
import {
  VEHICLE_LAYOUT,
  driftEntryHop,
  driftVisualYaw,
  gallopTimeScale,
  leanFromYawRate,
  reindeerStateFor,
  smoothTo,
  spinAngle,
  type ReindeerState,
} from './sleighVisualState';

const REINDEER_FADE = 0.2;

function enableShadows(root: Object3D, castShadow: boolean): void {
  root.traverse((child) => {
    const mesh = child as Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = castShadow;
      mesh.frustumCulled = false;
    }
  });
}

/** Procedural stand-in used until the sleigh GLB is available. */
function PlaceholderSleigh() {
  return (
    <group>
      <mesh position={[0, 0.55, 0]}>
        <boxGeometry args={[1.5, 0.6, 2.4]} />
        <meshLambertMaterial color="#d7263d" flatShading />
      </mesh>
      <mesh position={[0, 0.95, -0.9]}>
        <boxGeometry args={[1.5, 0.5, 0.4]} />
        <meshLambertMaterial color="#b3162f" flatShading />
      </mesh>
      {[-0.6, 0.6].map((x) => (
        <mesh key={x} position={[x, 0.15, 0.2]}>
          <boxGeometry args={[0.12, 0.12, 3]} />
          <meshLambertMaterial color="#ffc933" flatShading />
        </mesh>
      ))}
    </group>
  );
}

function PlaceholderReindeer({ lead }: { lead: boolean }) {
  return (
    <group>
      <mesh position={[0, 1.0, 0]}>
        <boxGeometry args={[0.7, 0.8, 1.5]} />
        <meshLambertMaterial color="#8a5230" flatShading />
      </mesh>
      <mesh position={[0, 1.7, 0.85]}>
        <boxGeometry args={[0.45, 0.5, 0.6]} />
        <meshLambertMaterial color="#8a5230" flatShading />
      </mesh>
      <mesh position={[0, 1.65, 1.2]}>
        <sphereGeometry args={[0.12, 8, 6]} />
        <meshLambertMaterial color={lead ? '#ff2a3d' : '#2b1a10'} emissive={lead ? '#ff2a3d' : '#000000'} flatShading />
      </mesh>
    </group>
  );
}

interface ReindeerRig {
  root: Object3D;
  mixer: AnimationMixer;
  actions: Map<string, AnimationAction>;
}

function buildReindeerRig(model: LoadedModel, castShadow: boolean, phase: number): ReindeerRig {
  const root = cloneModelScene(model);
  enableShadows(root, castShadow);
  const mixer = new AnimationMixer(root);
  const actions = new Map<string, AnimationAction>();
  for (const clip of model.animations) {
    const action = mixer.clipAction(clip);
    action.setLoop(LoopRepeat, Infinity);
    actions.set(clip.name, action);
  }
  const idle = actions.get('Idle');
  idle?.play();
  mixer.update(phase);
  return { root, mixer, actions };
}

interface ReindeerProps {
  modelKey: 'reindeer' | 'reindeer_lead';
  pose: AvatarPose;
  castShadow: boolean;
  phase: number;
}

/** One animated reindeer: gallops with the sleigh's speed, gets dizzy on spin-outs, cheers at the finish. */
function Reindeer({ modelKey, pose, castShadow, phase }: ReindeerProps) {
  const model = useModel(modelKey);
  const rig = useMemo(() => (model ? buildReindeerRig(model, castShadow, phase) : null), [model, castShadow, phase]);
  const current = useRef<ReindeerState | null>(null);

  useEffect(
    () => () => {
      if (!rig) return;
      // Only stop: uncaching here breaks the rig when React re-runs effects (StrictMode).
      rig.mixer.stopAllAction();
    },
    [rig],
  );

  useFrame((_, dt) => {
    if (!rig) return;
    const speed = Math.hypot(pose.vx, pose.vz);
    const next = reindeerStateFor(pose.anim, speed);
    if (next !== current.current) {
      const target = rig.actions.get(next) ?? rig.actions.get('Idle');
      const previous = current.current ? rig.actions.get(current.current) : null;
      if (target) {
        target.reset().setEffectiveWeight(1).play();
        if (previous && previous !== target) target.crossFadeFrom(previous, REINDEER_FADE, false);
      }
      current.current = next;
    }
    const action = rig.actions.get(next);
    if (action) action.setEffectiveTimeScale(next === 'Gallop' ? gallopTimeScale(speed) : 1);
    rig.mixer.update(Math.min(dt, 0.1));
  });

  if (!rig) return <PlaceholderReindeer lead={modelKey === 'reindeer_lead'} />;
  return <primitive object={rig.root} />;
}

/**
 * A player's sleigh: the chosen character sits on the seat, two reindeer pull it. The wrapper
 * leans into turns, hops while drifting and spins out when hit (all purely visual; the server
 * decides what happens).
 */
export function SleighVehicle({ sessionId, modelKey, pose, castShadow }: AvatarBodyProps) {
  const runtime = useGameRuntime();
  const bodyRef = useRef<Group>(null);
  const motion = useRef({
    prevRot: 0,
    yawRate: 0,
    driftYaw: 0,
    prevDriftDir: 0,
    driftStartedAt: -10,
    initialized: false,
  });
  const sleighModel = useModel('sleigh');
  const sleighRoot = useMemo(() => {
    if (!sleighModel) return null;
    const root = cloneModelScene(sleighModel);
    enableShadows(root, castShadow);
    return root;
  }, [sleighModel, castShadow]);

  useFrame(({ clock }, dt) => {
    const group = bodyRef.current;
    if (!group) return;
    const m = motion.current;
    if (!m.initialized) {
      m.prevRot = pose.rotY;
      m.initialized = true;
    }
    const delta = angleDiff(m.prevRot, pose.rotY);
    m.prevRot = pose.rotY;
    m.yawRate = smoothTo(m.yawRate, dt > 0 ? delta / dt : 0, dt, 10);
    const racer = runtime.store.transforms.latest(`p:${sessionId}`)?.racer;
    const driftDir = pose.driftDir ?? racer?.driftDir ?? 0;
    if (driftDir !== 0 && m.prevDriftDir === 0) {
      m.driftStartedAt = clock.elapsedTime;
    }
    m.prevDriftDir = driftDir;
    m.driftYaw = smoothTo(m.driftYaw, driftVisualYaw(driftDir), dt, 10);

    const speedScale = Math.min(1, Math.hypot(pose.vx, pose.vz) / 10);
    group.rotation.z = leanFromYawRate(m.yawRate) * speedScale;
    group.rotation.y = spinAngle(racer?.spinLeft ?? 0) + m.driftYaw;
    group.position.y = driftEntryHop(clock.elapsedTime - m.driftStartedAt);
  });

  const [seatX, seatY, seatZ] = VEHICLE_LAYOUT.seat;
  const { reindeerX, reindeerZ, centreOffsetZ } = VEHICLE_LAYOUT;
  return (
    <group ref={bodyRef}>
      <group position={[0, 0, centreOffsetZ]}>
        {sleighRoot ? <primitive object={sleighRoot} /> : <PlaceholderSleigh />}
        <DriftSparks pose={pose} />
        <group position={[seatX, seatY, seatZ]}>
          <CharacterModel modelKey={modelKey} pose={pose} castShadow={castShadow} seated />
        </group>
        <group position={[-reindeerX, 0, reindeerZ]}>
          <Reindeer modelKey="reindeer_lead" pose={pose} castShadow={castShadow} phase={0} />
        </group>
        <group position={[reindeerX, 0, reindeerZ]}>
          <Reindeer modelKey="reindeer" pose={pose} castShadow={castShadow} phase={0.18} />
        </group>
      </group>
      <StatusAuras sessionId={sessionId} pose={pose} />
    </group>
  );
}
