import { useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PlayerSnapshot } from '@average.dev/barrowfolk-shared';

const CAMERA_OFFSET_Y = 11;
const CAMERA_OFFSET_Z = 13;

export interface FollowCameraProps {
  localSessionId: string;
  playersRef: RefObject<Map<string, PlayerSnapshot>>;
}

export function FollowCamera({ localSessionId, playersRef }: FollowCameraProps) {
  const targetRef = useRef(new THREE.Vector3(0, 0.5, 0));
  const desiredPosRef = useRef(new THREE.Vector3(0, CAMERA_OFFSET_Y, CAMERA_OFFSET_Z));
  const desiredLookRef = useRef(new THREE.Vector3(0, 0.5, 0));
  const snappedRef = useRef(false);

  useFrame(({ camera }, delta) => {
    const localPlayer = playersRef.current?.get(localSessionId);
    const px = localPlayer?.x ?? 0;
    const py = localPlayer?.y ?? 0;
    const pz = localPlayer?.z ?? 0;

    desiredPosRef.current.set(px, py + CAMERA_OFFSET_Y, pz + CAMERA_OFFSET_Z);
    desiredLookRef.current.set(px, py + 0.5, pz);

    if (!snappedRef.current && localPlayer) {
      camera.position.copy(desiredPosRef.current);
      targetRef.current.copy(desiredLookRef.current);
      camera.lookAt(targetRef.current);
      snappedRef.current = true;
      return;
    }

    const alpha = Math.min(1, delta * 8);
    camera.position.lerp(desiredPosRef.current, alpha);
    targetRef.current.lerp(desiredLookRef.current, alpha);
    camera.lookAt(targetRef.current);
  });

  return null;
}
