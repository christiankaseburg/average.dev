import { useEffect, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { PlayerSnapshot } from '@average.dev/barrowfolk-shared';
import {
  DEFAULT_CAMERA_PERSPECTIVE,
  type CameraPerspective,
} from './camera/perspectiveConfig';

const MIN_AIM_DISTANCE = 0.15;
const MIN_OTS_FORWARD_DOT = 1.5;
const MAX_OTS_AIM_DIST = 60;
const OTS_FALLBACK_DISTANCE = 40;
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
  perspective?: CameraPerspective;
  touchAimYawRef?: RefObject<number | null>;
  onAimChange?: (yaw: number) => void;
  hideReticle?: boolean;
}

/**
 * Computes player aim yaw per perspective:
 * - isometric / arpg: raycasts the mouse cursor onto the horizontal aim plane + ring reticle.
 * - ots: raycasts the center-screen crosshair (0,0) with forward fallback.
 * - mobile twin-stick: uses touchAimYawRef override when active.
 */
export function CursorAimTracker({
  localSessionId,
  playersRef,
  localAimYawRef,
  perspective = DEFAULT_CAMERA_PERSPECTIVE,
  touchAimYawRef,
  onAimChange,
  hideReticle = false,
}: CursorAimTrackerProps) {
  const { gl } = useThree();
  const ndcRef = useRef<THREE.Vector2 | null>(null);
  const centerNdcRef = useRef(new THREE.Vector2(0, 0));
  const raycasterRef = useRef(new THREE.Raycaster());
  const aimPlaneRef = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.5));
  const hitPointRef = useRef(new THREE.Vector3());
  const forwardDirRef = useRef(new THREE.Vector3());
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
    const localPlayer = playersRef.current?.get(localSessionId);

    const emitYaw = (yaw: number): void => {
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
    };

    if (!localPlayer || !localPlayer.isAlive) {
      if (reticle) reticle.visible = false;
      return;
    }

    const touchYaw = touchAimYawRef?.current;
    if (typeof touchYaw === 'number' && Number.isFinite(touchYaw)) {
      if (reticle) reticle.visible = false;
      emitYaw(touchYaw);
      return;
    }

    if (perspective === 'ots') {
      if (reticle) reticle.visible = false;
      camera.getWorldDirection(forwardDirRef.current);
      const camFwdX = forwardDirRef.current.x;
      const camFwdZ = forwardDirRef.current.z;
      const camHorizLen = Math.hypot(camFwdX, camFwdZ);
      const normFwdX = camHorizLen > 1e-4 ? camFwdX / camHorizLen : 0;
      const normFwdZ = camHorizLen > 1e-4 ? camFwdZ / camHorizLen : -1;

      aimPlaneRef.current.set(new THREE.Vector3(0, 1, 0), -(localPlayer.y + 1.0));
      raycasterRef.current.setFromCamera(centerNdcRef.current, camera);
      const hit = raycasterRef.current.ray.intersectPlane(
        aimPlaneRef.current,
        hitPointRef.current
      );

      let targetX = localPlayer.x + normFwdX * OTS_FALLBACK_DISTANCE;
      let targetZ = localPlayer.z + normFwdZ * OTS_FALLBACK_DISTANCE;
      if (hit) {
        const dx = hit.x - localPlayer.x;
        const dz = hit.z - localPlayer.z;
        const forwardDot = dx * normFwdX + dz * normFwdZ;
        const dist = Math.hypot(dx, dz);
        if (forwardDot > MIN_OTS_FORWARD_DOT && dist < MAX_OTS_AIM_DIST) {
          targetX = hit.x;
          targetZ = hit.z;
        }
      }

      const aimDx = targetX - localPlayer.x;
      const aimDz = targetZ - localPlayer.z;
      if (Math.hypot(aimDx, aimDz) > MIN_AIM_DISTANCE) {
        emitYaw(Math.atan2(aimDx, aimDz));
      }
      return;
    }

    const ndc = ndcRef.current;
    if (!ndc) {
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

    emitYaw(Math.atan2(dx, dz));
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
