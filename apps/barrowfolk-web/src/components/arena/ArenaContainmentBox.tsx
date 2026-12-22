import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import {
  ARENA_CONTAINMENT_CONSTANTS,
  getArenaWallInset,
} from '@average.dev/barrowfolk-shared';

export interface ArenaContainmentBoxProps {
  arenaSize: number;
  showWireframe?: boolean;
}

const NOOP_RAYCAST = (): null => null;

/**
 * Visualizes the authoritative 3D Arena Containment Box when developer
 * wireframe inspection is enabled. Completely invisible and non-raycasting
 * during normal gameplay; server physics enforces the exact same bounds.
 */
export function ArenaContainmentBox({
  arenaSize,
  showWireframe = false,
}: ArenaContainmentBoxProps) {
  const wallInset = getArenaWallInset(arenaSize);
  const innerSize = Math.max(1, arenaSize - wallInset * 2);
  const boxHeight = ARENA_CONTAINMENT_CONSTANTS.BOX_HEIGHT;

  const edgesGeometry = useMemo(() => {
    const box = new THREE.BoxGeometry(innerSize, boxHeight, innerSize);
    const edges = new THREE.EdgesGeometry(box);
    box.dispose();
    return edges;
  }, [innerSize, boxHeight]);

  useEffect(() => {
    return () => {
      edgesGeometry.dispose();
    };
  }, [edgesGeometry]);

  if (!showWireframe) return null;

  return (
    <group
      name="arena-containment-box"
      position={[0, boxHeight / 2, 0]}
      userData={{ innerSize, height: boxHeight }}
    >
      <mesh raycast={NOOP_RAYCAST}>
        <boxGeometry args={[innerSize, boxHeight, innerSize]} />
        <meshBasicMaterial
          color="#38bdf8"
          transparent
          opacity={0.05}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <lineSegments geometry={edgesGeometry} raycast={NOOP_RAYCAST}>
        <lineBasicMaterial color="#38bdf8" transparent opacity={0.45} />
      </lineSegments>
    </group>
  );
}
