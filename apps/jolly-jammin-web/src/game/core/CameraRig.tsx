import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { PerspectiveCamera, Vector3 } from 'three';
import type { CameraPreset } from '@average.dev/jolly-jammin-shared';
import { createCameraPlan, lerpAngle, planChase, planFeast, planFollow, planOverview } from './cameraMath';
import type { AvatarPose } from './poses';
import { useGameRuntime } from './runtime';

const FOLLOW_DAMPING = 5.5;
const CHASE_YAW_DAMPING = 3.2;
const CHASE_POSITION_DAMPING = 9;

export interface CameraRigProps {
  preset: CameraPreset;
}

/**
 * Camera presets (both look along -Z):
 * - `arena-overview`: fixed high 3/4 view of the arena from +Z, distance adapted to the aspect.
 * - `follow`: behind the local player (or the leading active player when the local one is out).
 */
export function CameraRig({ preset }: CameraRigProps) {
  const runtime = useGameRuntime();
  const rig = useMemo(
    () => ({
      plan: createCameraPlan(),
      position: new Vector3(),
      look: new Vector3(),
      initialized: false,
      yaw: 0,
      boost: 0,
      fov: 0,
      getPose: (id: string): AvatarPose | undefined => runtime.poses.get(id),
      findLeader: (): AvatarPose | null => runtime.poses.findLeader(),
      findBiggest: (): AvatarPose | null => runtime.poses.findBiggest(),
    }),
    [runtime],
  );

  useFrame((state, dt) => {
    const camera = state.camera as PerspectiveCamera;
    const aspect = state.size.width / Math.max(1, state.size.height);

    if (preset === 'arena-overview') {
      planOverview(aspect, rig.plan);
      camera.position.set(rig.plan.px, rig.plan.py, rig.plan.pz);
      camera.lookAt(rig.plan.lx, rig.plan.ly, rig.plan.lz);
      applyFov(camera, rig.plan.fov, rig);
      return;
    }

    const target = pickFollowTarget(
      runtime.store.getSnapshot().selfSessionId,
      rig.getPose,
      preset === 'feast' ? rig.findBiggest : rig.findLeader,
    );
    if (!target) return;
    if (preset === 'chase') {
      const speed = Math.hypot(target.vx, target.vz);
      const selfId = runtime.store.getSnapshot().selfSessionId;
      const racer = runtime.store.transforms.latest(`p:${selfId}`)?.racer;
      const boostTarget = racer && racer.boostLeft > 0 ? 1 : target.tucking ? 0.55 : 0;
      rig.boost += (boostTarget - rig.boost) * (1 - Math.exp(-6 * Math.min(dt, 0.1)));
      const yawK = rig.initialized ? 1 - Math.exp(-CHASE_YAW_DAMPING * Math.min(dt, 0.1)) : 1;
      rig.yaw = lerpAngle(rig.yaw, target.rotY, yawK);
      planChase(target.x, target.y, target.z, rig.yaw, Math.min(1, speed / 23.5), rig.boost, aspect, rig.plan);
    } else if (preset === 'feast') {
      planFeast(target.x, target.y, target.z, target.scale || 1, aspect, rig.plan);
    } else {
      planFollow(target.x, target.y, target.z, aspect, rig.plan);
    }
    const damping = preset === 'chase' ? CHASE_POSITION_DAMPING : FOLLOW_DAMPING;
    const k = rig.initialized ? 1 - Math.exp(-damping * Math.min(dt, 0.1)) : 1;
    rig.position.x += (rig.plan.px - rig.position.x) * k;
    rig.position.y += (rig.plan.py - rig.position.y) * k;
    rig.position.z += (rig.plan.pz - rig.position.z) * k;
    rig.look.x += (rig.plan.lx - rig.look.x) * k;
    rig.look.y += (rig.plan.ly - rig.look.y) * k;
    rig.look.z += (rig.plan.lz - rig.look.z) * k;
    rig.initialized = true;
    camera.position.copy(rig.position);
    camera.lookAt(rig.look);
    applyFov(camera, rig.plan.fov, rig);
  });

  return null;
}

function applyFov(camera: PerspectiveCamera, fov: number, rig: { fov: number }): void {
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  rig.fov = fov;
}

/** Local player when active, otherwise the leading active player (spectating). */
export function pickFollowTarget(
  selfId: string,
  getPose: (id: string) => AvatarPose | undefined,
  findLeader: () => AvatarPose | null,
): AvatarPose | null {
  const self = getPose(selfId);
  if (self?.valid && self.active) return self;
  return findLeader() ?? (self?.valid ? self : null);
}
