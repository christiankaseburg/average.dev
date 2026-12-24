import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { DirectionalLight } from 'three';
import type { SkyEnvironment } from '../minigames/ClientMinigameModule';
import type { QualityProfile } from './quality';
import { useGameRuntime } from './runtime';

export interface LightingProps {
  environment: SkyEnvironment;
  quality: QualityProfile;
  /** Shadow frustum follows the local player (race) instead of staying at the origin. */
  followLocal: boolean;
}

const SUN_OFFSET = { x: 9, y: 17, z: 8 } as const;
const SHADOW_EXTENT = 15;

/** One hemisphere + one directional light. The directional light only casts shadows on `high`. */
export function Lighting({ environment, quality, followLocal }: LightingProps) {
  const runtime = useGameRuntime();
  const sun = useMemo(() => new DirectionalLight(environment.sunColor, 2.1), [environment.sunColor]);

  useEffect(() => {
    sun.castShadow = quality.shadows;
    if (quality.shadows) {
      sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
      const cam = sun.shadow.camera;
      cam.left = -SHADOW_EXTENT;
      cam.right = SHADOW_EXTENT;
      cam.top = SHADOW_EXTENT;
      cam.bottom = -SHADOW_EXTENT;
      cam.near = 1;
      cam.far = 60;
      cam.updateProjectionMatrix();
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.04;
    }
    sun.position.set(SUN_OFFSET.x, SUN_OFFSET.y, SUN_OFFSET.z);
    sun.target.position.set(0, 0, 0);
    return () => sun.dispose();
  }, [sun, quality]);

  useFrame(() => {
    if (!followLocal) return;
    const self = runtime.poses.get(runtime.store.getSnapshot().selfSessionId);
    if (!self?.valid) return;
    sun.target.position.set(self.x, self.y, self.z);
    sun.position.set(self.x + SUN_OFFSET.x, self.y + SUN_OFFSET.y, self.z + SUN_OFFSET.z);
    sun.target.updateMatrixWorld();
  });

  return (
    <>
      <hemisphereLight args={[environment.hemiSky, environment.hemiGround, 1.15]} />
      <primitive object={sun} />
      <primitive object={sun.target} />
    </>
  );
}
