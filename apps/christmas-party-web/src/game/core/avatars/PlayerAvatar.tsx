import { useFrame } from '@react-three/fiber';
import { memo, useMemo, useRef, type ComponentType } from 'react';
import type { Group, Mesh } from 'three';
import { CHARACTER_REGISTRY, type CharacterId } from '@average.dev/christmas-party-shared';
import { INTERPOLATION_DELAY } from '../../../state/transformBuffer';
import type { AvatarBodyProps, ClientWorld } from '../../minigames/ClientMinigameModule';
import { soundManager } from '../audio/SoundManager';
import { useGameRuntime } from '../runtime';
import { BlobShadow } from './BlobShadow';
import { CharacterModel } from './CharacterModel';
import { NameTag } from './NameTag';
import { groundHeightAt, writeInterpolatedPose } from './poseSampling';

export interface PlayerAvatarProps {
  sessionId: string;
  name: string;
  characterId: CharacterId;
  isSelf: boolean;
  world: ClientWorld;
  /** Hide this avatar once the player is out of the round (Frosty Tiles). */
  hideWhenInactive: boolean;
  /** Optional replacement for the default character body (e.g. a sleigh). */
  AvatarBody?: ComponentType<AvatarBodyProps>;
  nameTagHeight?: number;
}

const LANDING_MIN_AIR_SECONDS = 0.3;
const BLOB_LIFT = 0.03;
const BLOB_FADE_HEIGHT = 4;

interface AirState {
  airborne: boolean;
  airSince: number;
}

/**
 * One player in the world. Remote players are interpolated ~100 ms behind the newest server
 * snapshot; the local player's pose is written by the `LocalPlayerDriver` (prediction). All
 * transforms are mutated on refs inside `useFrame`: no React state, no per-frame allocations.
 */
function PlayerAvatarImpl({
  sessionId,
  name,
  characterId,
  isSelf,
  world,
  hideWhenInactive,
  AvatarBody,
  nameTagHeight,
}: PlayerAvatarProps) {
  const runtime = useGameRuntime();
  const def = CHARACTER_REGISTRY[characterId];
  const pose = useMemo(() => runtime.poses.ensure(sessionId), [runtime, sessionId]);
  const groupRef = useRef<Group>(null);
  const tagRef = useRef<Group>(null);
  const blobRef = useRef<Mesh>(null);
  const air = useRef<AirState>({ airborne: false, airSince: 0 });
  const useBlob = !runtime.quality.shadows;

  useFrame(({ clock }) => {
    if (!isSelf) {
      writeInterpolatedPose(runtime.store.transforms, sessionId, pose, performance.now() / 1000 - INTERPOLATION_DELAY);
    }
    const group = groupRef.current;
    if (!group) return;
    const visible = pose.valid && !(hideWhenInactive && !pose.active);
    group.visible = visible;
    if (blobRef.current) blobRef.current.visible = false;
    if (!visible) return;

    group.position.set(pose.x, pose.y, pose.z);
    group.rotation.y = pose.rotY;
    if (tagRef.current) {
      const baseHeight = nameTagHeight ?? 1.85;
      tagRef.current.position.y = (Math.max(1, pose.scale || 1) - 1) * baseHeight;
    }
    trackAirborne(clock.elapsedTime);
    placeBlob();
  }, -20);

  function trackAirborne(time: number): void {
    const state = air.current;
    const airborne = !pose.grounded;
    if (airborne && !state.airborne) {
      state.airSince = time;
      if (isSelf && pose.anim === 'jump') soundManager.play('jump');
    } else if (!airborne && state.airborne && time - state.airSince > LANDING_MIN_AIR_SECONDS && pose.y > -1) {
      runtime.emitter.emit('snow_puff', { x: pose.x, y: pose.y, z: pose.z, targetId: sessionId });
    }
    state.airborne = airborne;
  }

  function placeBlob(): void {
    const blob = blobRef.current;
    if (!blob || !useBlob) return;
    const ground = groundHeightAt(world.colliders, pose.x, pose.z, pose.y);
    if (ground === Number.NEGATIVE_INFINITY) return;
    const height = Math.max(0, pose.y - ground);
    const scale = Math.max(0.35, 1 - height / BLOB_FADE_HEIGHT) * (pose.scale || 1);
    blob.position.set(pose.x, ground + BLOB_LIFT, pose.z);
    blob.scale.set(scale, 1, scale);
    blob.visible = true;
  }

  return (
    <>
      <group ref={groupRef} visible={false}>
        {AvatarBody ? (
          <AvatarBody
            sessionId={sessionId}
            modelKey={def.modelKey}
            pose={pose}
            castShadow={runtime.quality.shadows}
            isSelf={isSelf}
          />
        ) : (
          <CharacterModel modelKey={def.modelKey} pose={pose} castShadow={runtime.quality.shadows} />
        )}
        <group ref={tagRef}>
          <NameTag name={name} accent={def.accent} isSelf={isSelf} height={nameTagHeight} />
        </group>
      </group>
      {useBlob ? <BlobShadow meshRef={blobRef} /> : null}
    </>
  );
}

export const PlayerAvatar = memo(PlayerAvatarImpl);
