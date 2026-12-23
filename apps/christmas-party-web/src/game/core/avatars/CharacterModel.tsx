import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { AnimationMixer, Group, Mesh, Object3D } from 'three';
import { AnimationMixer as Mixer } from 'three';
import type { PlayerAnimState } from '@average.dev/christmas-party-shared';
import { getPlaceholderParts } from '../../../assets/placeholders';
import { cloneModelScene, useModel, type LoadedModel } from '../../../assets/useModel';
import { AnimationController } from './AnimationController';
import { createMotion, placeholderMotion } from './placeholderMotion';
import type { AvatarPose } from '../poses';

export interface CharacterModelProps {
  /** Logical asset key (`CHARACTER_REGISTRY[id].modelKey`). */
  modelKey: string;
  pose: AvatarPose;
  castShadow: boolean;
  /** Sitting in a vehicle: uses the Sit* clips. */
  seated?: boolean;
}

const MAX_DT = 0.1;

/** Skinned GLB character driven by the `AnimationController`. */
function GlbCharacter({
  model,
  pose,
  castShadow,
  seated = false,
}: {
  model: LoadedModel;
  pose: AvatarPose;
  castShadow: boolean;
  seated?: boolean;
}) {
  const rig = useMemo(() => {
    const root: Object3D = cloneModelScene(model);
    root.traverse((child) => {
      const mesh = child as Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = castShadow;
        mesh.frustumCulled = false;
      }
    });
    const mixer: AnimationMixer = new Mixer(root);
    return { root, mixer, controller: new AnimationController(mixer, model.animations, seated) };
  }, [model, castShadow, seated]);

  useEffect(
    () => () => {
      rig.controller.dispose();
      rig.mixer.uncacheRoot(rig.root);
    },
    [rig],
  );

  useFrame((_, dt) => {
    rig.controller.set(pose.anim);
    rig.controller.update(Math.min(dt, MAX_DT));
  }, -10);

  return <primitive object={rig.root} />;
}

interface MotionState {
  anim: PlayerAnimState | '';
  since: number;
}

/** Procedural chunky figure used whenever the GLB (or the manifest) is missing. */
function PlaceholderFigure({ modelKey, pose, castShadow }: CharacterModelProps) {
  const parts = useMemo(() => getPlaceholderParts(modelKey), [modelKey]);
  const outer = useRef<Group>(null);
  const inner = useRef<Group>(null);
  const state = useRef<MotionState>({ anim: '', since: 0 });
  const motion = useMemo(createMotion, []);

  useFrame(({ clock }) => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const t = clock.elapsedTime;
    const s = state.current;
    if (pose.anim !== s.anim) {
      s.anim = pose.anim;
      s.since = t;
    }
    placeholderMotion(motion, s.anim, t, t - s.since);
    o.position.y = motion.bobY + motion.liftY;
    o.rotation.y = motion.spinY;
    i.rotation.set(motion.tiltX, 0, motion.tiltZ);
    i.scale.set(motion.scaleXZ, motion.scaleY, motion.scaleXZ);
  }, -10);

  return (
    <group ref={outer}>
      <group ref={inner}>
        {parts.map((part, index) => (
          <mesh
            key={index}
            geometry={part.geometry}
            material={part.material}
            castShadow={castShadow}
          />
        ))}
      </group>
    </group>
  );
}

/** GLB when available, otherwise the placeholder: the game never waits for assets. */
export function CharacterModel(props: CharacterModelProps) {
  const model = useModel(props.modelKey);
  if (model) return <GlbCharacter model={model} pose={props.pose} castShadow={props.castShadow} seated={props.seated} />;
  return <PlaceholderFigure {...props} />;
}
