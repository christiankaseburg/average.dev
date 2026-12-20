import { useEffect, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { PlayerSnapshot } from '@average.dev/barrowfolk-shared';

const MIN_AIM_DISTANCE = 0.15;
const SYNC_INTERVAL_MS = 40;
const MIN_ANGLE_DELTA_RAD = 0.03;
const SNAP_ANGLE_DELTA_RAD = 0.25;

function shortestAngleDiff(a: number, b: number): number {
  let diff = a - b;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff);
}

export interface CursorAimTrackerProps {
  localSessionId: string;
  playersRef: RefObject<Map<string, PlayerSnapshot>>;
  localAimYawRef: RefObject<number | null>;
  onAimChange?: (yaw: number) => void;
  hideReticle?: boolean;
}

/**
 * Raycasts the mouse cursor onto the player's horizontal aim plane, renders
 * a subtle ground reticle ring, updates localAimYawRef immediately for crisp
 * visual rotation, and emits throttled aim updates to the server.
 */
export function CursorAimTracker({
  localSessionId,
  playersRef,
  localAimYawRef,
  onAimChange,
  hideReticle = false,
}: CursorAimTrackerProps) {
  const { gl } = useThree();
  const ndcRef = useRef<THREE.Vector2 | null>(null);
  const raycasterRef = useRef(new THREE.Raycaster());
  const aimPlaneRef = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.5));
  const hitPointRef = useRef(new THREE.Vector3());
  const reticleRef = useRef<THREE.Mesh>(null);
  const lastSentYawRef = useRef<number | null>(null);
  const lastSentAtRef = useRef(0);
  const onAimChangeRef = useRef(onAimChange);
  onAimChangeRef.current = onAimChange;

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent): void => {
      const rect = gl.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      if (!ndcRef.current) {
        ndcRef.current = new THREE.Vector2(x, y);
      } else {
        ndcRef.current.set(x, y);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, [gl]);

  useFrame(({ camera }) => {
    const reticle = reticleRef.current;
    const ndc = ndcRef.current;
    const localPlayer = playersRef.current?.get(localSessionId);

    if (!ndc || !localPlayer || !localPlayer.isAlive) {
      if (reticle) reticle.visible = false;
      return;
    }

    aimPlaneRef.current.set(new THREE.Vector3(0, 1, 0), -(localPlayer.y + 0.5));
    raycasterRef.current.setFromCamera(ndc, camera);
    const hit = raycasterRef.current.ray.intersectPlane(
      aimPlaneRef.current,
      hitPointRef.current
    );

    if (!hit) {
      if (reticle) reticle.visible = false;
      return;
    }

    if (reticle) {
      reticle.visible = !hideReticle;
      reticle.position.set(hit.x, 0.03, hit.z);
    }

    const dx = hit.x - localPlayer.x;
    const dz = hit.z - localPlayer.z;
    if (Math.hypot(dx, dz) <= MIN_AIM_DISTANCE) return;

    const yaw = Math.atan2(dx, dz);
    localAimYawRef.current = yaw;

    const now = performance.now();
    const prevYaw = lastSentYawRef.current;
    const diff = prevYaw === null ? Math.PI : shortestAngleDiff(yaw, prevYaw);
    const shouldEmit =
      prevYaw === null ||
      diff > SNAP_ANGLE_DELTA_RAD ||
      (now - lastSentAtRef.current >= SYNC_INTERVAL_MS && diff > MIN_ANGLE_DELTA_RAD);

    if (shouldEmit) {
      lastSentYawRef.current = yaw;
      lastSentAtRef.current = now;
      onAimChangeRef.current?.(yaw);
    }
  });

  return (
    <mesh
      ref={reticleRef}
      visible={false}
      rotation={[-Math.PI / 2, 0, 0]}
      raycast={() => null}
    >
      <ringGeometry args={[0.26, 0.36, 32]} />
      <meshBasicMaterial color="#2f5d3a" transparent opacity={0.78} depthWrite={false} />
    </mesh>
  );
}
