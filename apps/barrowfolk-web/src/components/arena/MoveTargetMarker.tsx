import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  MOVEMENT_CONSTANTS,
  getArenaWallInset,
  type ResourceNodeSnapshot,
} from '@average.dev/barrowfolk-shared';
import { findClickedResourceNode } from './resources/harvestTargeting';

export interface WorldMoveTarget {
  x: number;
  z: number;
}

export interface MoveTargetMarkerProps {
  target: WorldMoveTarget | null;
}

/**
 * Animated ground ring shown at the active click-to-move destination in 3/4 ARPG mode.
 */
export function MoveTargetMarker({ target }: MoveTargetMarkerProps) {
  const outerRef = useRef<THREE.Mesh>(null);
  const innerRef = useRef<THREE.Mesh>(null);
  const timeRef = useRef(0);

  useFrame((_, delta) => {
    if (!target) return;
    timeRef.current += delta;
    const pulse = 0.5 + 0.5 * Math.sin(timeRef.current * 6);
    if (outerRef.current) {
      const s = 0.9 + pulse * 0.28;
      outerRef.current.scale.set(s, s, 1);
    }
    if (innerRef.current) {
      const s = 1 - pulse * 0.2;
      innerRef.current.scale.set(s, s, 1);
    }
  });

  if (!target) return null;

  return (
    <group position={[target.x, 0.04, target.z]}>
      <mesh ref={outerRef} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[0.38, 0.52, 28]} />
        <meshBasicMaterial color="#2f5d3a" transparent opacity={0.85} depthWrite={false} />
      </mesh>
      <mesh ref={innerRef} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[0.14, 20]} />
        <meshBasicMaterial color="#f59e0b" transparent opacity={0.9} depthWrite={false} />
      </mesh>
    </group>
  );
}

export interface ArpgGroundClickControllerProps {
  enabled: boolean;
  arenaSize: number;
  resourceNodes?: readonly ResourceNodeSnapshot[];
  onSetMoveTarget?: (target: WorldMoveTarget) => void;
  onClickResourceNode?: (node: ResourceNodeSnapshot) => void;
}

const MOVE_HOLD_SYNC_INTERVAL_MS = 65;

/**
 * Captures left-click and left-drag on the canvas in 3/4 ARPG mode (unless Shift is held)
 * and projects the pointer onto the ground plane to issue click-to-move destinations or
 * click-to-harvest commands when clicking a live resource node.
 */
export function ArpgGroundClickController({
  enabled,
  arenaSize,
  resourceNodes = [],
  onSetMoveTarget,
  onClickResourceNode,
}: ArpgGroundClickControllerProps) {
  const { gl, camera } = useThree();
  const raycasterRef = useRef(new THREE.Raycaster());
  const groundPlaneRef = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  const hitPointRef = useRef(new THREE.Vector3());
  const ndcRef = useRef(new THREE.Vector2());
  const holdingRef = useRef(false);
  const lastEmitAtRef = useRef(0);
  const onSetMoveTargetRef = useRef(onSetMoveTarget);
  const onClickResourceNodeRef = useRef(onClickResourceNode);
  const resourceNodesRef = useRef<readonly ResourceNodeSnapshot[]>(resourceNodes);
  onSetMoveTargetRef.current = onSetMoveTarget;
  onClickResourceNodeRef.current = onClickResourceNode;
  resourceNodesRef.current = resourceNodes;

  useEffect(() => {
    if (!enabled) {
      holdingRef.current = false;
      return undefined;
    }

    const dom = gl.domElement;
    const maxBound = Math.max(
      1,
      arenaSize / 2 - getArenaWallInset(arenaSize) - MOVEMENT_CONSTANTS.PLAYER_HALF_EXTENT
    );

    const projectGroundHit = (clientX: number, clientY: number): WorldMoveTarget | null => {
      const rect = dom.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      const x = ((clientX - rect.left) / rect.width) * 2 - 1;
      const y = -((clientY - rect.top) / rect.height) * 2 + 1;
      ndcRef.current.set(x, y);
      raycasterRef.current.setFromCamera(ndcRef.current, camera);
      const hit = raycasterRef.current.ray.intersectPlane(
        groundPlaneRef.current,
        hitPointRef.current
      );
      if (!hit) return null;
      return {
        x: Math.max(-maxBound, Math.min(maxBound, hit.x)),
        z: Math.max(-maxBound, Math.min(maxBound, hit.z)),
      };
    };

    const projectAndEmit = (clientX: number, clientY: number, force: boolean): void => {
      const now = performance.now();
      if (!force && now - lastEmitAtRef.current < MOVE_HOLD_SYNC_INTERVAL_MS) return;
      const target = projectGroundHit(clientX, clientY);
      if (!target) return;

      lastEmitAtRef.current = now;
      onSetMoveTargetRef.current?.(target);
    };

    const handlePointerDown = (event: PointerEvent): void => {
      if (event.button !== 0 || event.shiftKey || event.pointerType === 'touch') return;
      const hit = projectGroundHit(event.clientX, event.clientY);
      if (!hit) return;

      if (onClickResourceNodeRef.current) {
        const clickedNode = findClickedResourceNode(
          hit.x,
          hit.z,
          resourceNodesRef.current
        );
        if (clickedNode) {
          holdingRef.current = false;
          onClickResourceNodeRef.current(clickedNode);
          return;
        }
      }

      holdingRef.current = true;
      lastEmitAtRef.current = performance.now();
      onSetMoveTargetRef.current?.(hit);
    };

    const handlePointerMove = (event: PointerEvent): void => {
      if (!holdingRef.current || event.pointerType === 'touch') return;
      if (event.shiftKey) {
        holdingRef.current = false;
        return;
      }
      projectAndEmit(event.clientX, event.clientY, false);
    };

    const stopHolding = (): void => {
      holdingRef.current = false;
    };

    dom.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', stopHolding);
    window.addEventListener('pointercancel', stopHolding);
    window.addEventListener('blur', stopHolding);

    return () => {
      dom.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', stopHolding);
      window.removeEventListener('pointercancel', stopHolding);
      window.removeEventListener('blur', stopHolding);
    };
  }, [enabled, arenaSize, gl, camera]);

  return null;
}
