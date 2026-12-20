import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  MOVEMENT_CONSTANTS,
  collectOpenConnectors,
  computeBuilderPlacement,
  dedupeWorldPoints,
  type BlockingCircle,
  type BuildableDefinition,
  type BuilderPlacementResult,
  type PlacedStructureSnapshot,
  type PlayerSnapshot,
  type WorldPoint2D,
} from '@average.dev/barrowfolk-shared';
import { BuildableVisual } from './BuildableVisual';

export interface BuilderPlacementPreviewProps {
  activeDefinition: BuildableDefinition | null;
  movingStructureId: string | null;
  existingStructures: PlacedStructureSnapshot[];
  playersRef: RefObject<Map<string, PlayerSnapshot>>;
  arenaSize: number;
  gridSize: number | null;
  chainSnapEnabled: boolean;
  manualRotationY: number;
  onConfirmPlace: (x: number, z: number, rotationY: number) => void;
  onClearSelection: () => void;
}

export function BuilderPlacementPreview({
  activeDefinition,
  movingStructureId,
  existingStructures,
  playersRef,
  arenaSize,
  gridSize,
  chainSnapEnabled,
  manualRotationY,
  onConfirmPlace,
  onClearSelection,
}: BuilderPlacementPreviewProps) {
  const { gl } = useThree();
  const ndcRef = useRef<THREE.Vector2 | null>(null);
  const raycasterRef = useRef(new THREE.Raycaster());
  const groundPlaneRef = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  const hitPointRef = useRef(new THREE.Vector3());
  const ghostGroupRef = useRef<THREE.Group>(null);
  const latestPlacementRef = useRef<BuilderPlacementResult | null>(null);

  const [ghostColor, setGhostColor] = useState<string>('#22c55e');
  const [snappedPoints, setSnappedPoints] = useState<WorldPoint2D[]>([]);

  const openFenceConnectors = useMemo(() => {
    if (!activeDefinition || activeDefinition.snapping.defaultMode !== 'chain') {
      return [];
    }
    const raw = collectOpenConnectors(
      existingStructures,
      movingStructureId ?? undefined
    );
    return dedupeWorldPoints(raw);
  }, [activeDefinition, existingStructures, movingStructureId]);

  useEffect(() => {
    if (!activeDefinition) {
      latestPlacementRef.current = null;
      setSnappedPoints([]);
    }
  }, [activeDefinition]);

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
    const ghost = ghostGroupRef.current;
    const ndc = ndcRef.current;
    if (!activeDefinition || !ndc) {
      if (ghost) ghost.visible = false;
      latestPlacementRef.current = null;
      return;
    }

    raycasterRef.current.setFromCamera(ndc, camera);
    const hit = raycasterRef.current.ray.intersectPlane(
      groundPlaneRef.current,
      hitPointRef.current
    );
    if (!hit) {
      if (ghost) ghost.visible = false;
      latestPlacementRef.current = null;
      return;
    }

    const blockingCircles: BlockingCircle[] = [];
    playersRef.current?.forEach((player) => {
      if (!player.isAlive) return;
      blockingCircles.push({
        x: player.x,
        z: player.z,
        radius: MOVEMENT_CONSTANTS.PLAYER_HALF_EXTENT,
      });
    });

    const placement = computeBuilderPlacement(
      activeDefinition,
      hit.x,
      hit.z,
      manualRotationY,
      existingStructures,
      arenaSize,
      {
        gridSize,
        chainSnapEnabled,
        ignoreStructureId: movingStructureId ?? undefined,
        blockingCircles,
      }
    );

    latestPlacementRef.current = placement;

    if (ghost) {
      ghost.visible = true;
      ghost.position.set(placement.x, 0, placement.z);
      ghost.rotation.set(0, placement.rotationY, 0);
    }

    const nextColor = !placement.isValid
      ? '#ef4444'
      : placement.snapKind === 'chain'
        ? '#0ea5e9'
        : '#22c55e';

    setGhostColor((prev) => (prev === nextColor ? prev : nextColor));
    setSnappedPoints((prev) => {
      if (
        prev.length === placement.snappedPoints.length &&
        prev.every(
          (pt, idx) =>
            pt.x === placement.snappedPoints[idx].x &&
            pt.z === placement.snappedPoints[idx].z
        )
      ) {
        return prev;
      }
      return placement.snappedPoints;
    });
  });

  const handleGroundPointerDown = (event: ThreeEvent<PointerEvent>): void => {
    if (event.button !== 0) return;
    event.stopPropagation();

    if (!activeDefinition) {
      onClearSelection();
      return;
    }

    const placement = latestPlacementRef.current;
    if (placement && placement.isValid) {
      onConfirmPlace(placement.x, placement.z, placement.rotationY);
    }
  };

  return (
    <group>
      {/* Invisible ground hit plane capturing builder clicks cleanly in R3F */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.004, 0]}
        onPointerDown={handleGroundPointerDown}
      >
        <planeGeometry args={[arenaSize, arenaSize]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Subtle markers on existing fence endpoints when fence tool is active */}
      {activeDefinition &&
        chainSnapEnabled &&
        openFenceConnectors.map((conn, idx) => (
          <mesh
            key={`open-conn-${idx}`}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[conn.x, 0.025, conn.z]}
            raycast={() => null}
          >
            <ringGeometry args={[0.12, 0.2, 20]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.55} depthWrite={false} />
          </mesh>
        ))}

      {/* Active snapped connector highlight rings */}
      {snappedPoints.map((pt, idx) => (
        <mesh
          key={`snap-pt-${idx}`}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[pt.x, 0.04, pt.z]}
          raycast={() => null}
        >
          <ringGeometry args={[0.2, 0.34, 24]} />
          <meshBasicMaterial color="#0ea5e9" transparent opacity={0.95} depthWrite={false} />
        </mesh>
      ))}

      {/* Wireframe placement ghost */}
      <group ref={ghostGroupRef} visible={false}>
        {activeDefinition && (
          <BuildableVisual
            definition={activeDefinition}
            renderMode="wireframe-ghost"
            wireframeColor={ghostColor}
          />
        )}
      </group>
    </group>
  );
}
