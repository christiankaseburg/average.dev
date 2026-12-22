import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import {
  SURVIVAL_MAP_CONSTANTS,
  type ResourceNodeSnapshot,
} from '@average.dev/barrowfolk-shared';
import { InstancedMapAssetBatch } from '../map/InstancedMapAssetBatch';
import type { MapInstanceTransform } from '../map/mapAssets';
import { ResourceTransformFx, type ResourceFxEvent } from './ResourceTransformFx';

export interface ArenaResourceNodesProps {
  nodes: ResourceNodeSnapshot[];
  nearbyNodeId?: string | null;
  previewTransformSeq?: number;
}

function deterministicNodeYaw(id: string, x: number, z: number): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  const seed = Math.abs(hash + Math.round(x * 7 + z * 13)) % 360;
  return (seed * Math.PI) / 180;
}

/**
 * Renders live and depleted Wood (olive tree / stump) and Stone (limestone boulder / rubble)
 * resource nodes via THREE.InstancedMesh, plus custom GLSL fall/shatter transformation FX
 * whenever nodes are harvested or depleted.
 */
export function ArenaResourceNodes({
  nodes,
  nearbyNodeId = null,
  previewTransformSeq = 0,
}: ArenaResourceNodesProps) {
  const prevRemainingRef = useRef<Map<string, number>>(new Map());
  const hasSeededRef = useRef(false);
  const nextFxIdRef = useRef(1);
  const lastPreviewSeqRef = useRef(previewTransformSeq);
  const [fxEvents, setFxEvents] = useState<ResourceFxEvent[]>([]);

  const handleFxComplete = useCallback((id: number) => {
    setFxEvents((prev) => prev.filter((ev) => ev.id !== id));
  }, []);

  useEffect(() => {
    const prevMap = prevRemainingRef.current;
    if (!hasSeededRef.current) {
      hasSeededRef.current = true;
      for (const node of nodes) {
        prevMap.set(node.id, node.remaining);
      }
      return;
    }

    const spawned: ResourceFxEvent[] = [];
    const seen = new Set<string>();
    for (const node of nodes) {
      seen.add(node.id);
      const prev = prevMap.get(node.id);
      if (prev !== undefined && prev > node.remaining && prev > 0) {
        spawned.push({
          id: nextFxIdRef.current++,
          kind: node.remaining <= 0 ? 'deplete' : 'hit',
          resourceType: node.resourceType,
          x: node.x,
          z: node.z,
          rotationY: deterministicNodeYaw(node.id, node.x, node.z),
        });
      }
      prevMap.set(node.id, node.remaining);
    }

    for (const key of Array.from(prevMap.keys())) {
      if (!seen.has(key)) {
        prevMap.delete(key);
      }
    }

    if (spawned.length > 0) {
      setFxEvents((prev) => [...prev, ...spawned]);
    }
  }, [nodes]);

  useEffect(() => {
    if (previewTransformSeq === lastPreviewSeqRef.current) return;
    lastPreviewSeqRef.current = previewTransformSeq;
    const node = nodes[0];
    if (!node) return;
    setFxEvents((prev) => [
      ...prev,
      {
        id: nextFxIdRef.current++,
        kind: 'deplete',
        resourceType: node.resourceType,
        x: node.x,
        z: node.z,
        rotationY: deterministicNodeYaw(node.id, node.x, node.z),
      },
    ]);
  }, [previewTransformSeq, nodes]);

  const { liveWood, depletedWood, liveStone, depletedStone, nearbyNode } = useMemo(() => {
    const liveW: MapInstanceTransform[] = [];
    const depletedW: MapInstanceTransform[] = [];
    const liveS: MapInstanceTransform[] = [];
    const depletedS: MapInstanceTransform[] = [];
    let nearby: ResourceNodeSnapshot | null = null;

    for (const node of nodes) {
      const transform: MapInstanceTransform = {
        x: node.x,
        y: 0,
        z: node.z,
        rotationY: deterministicNodeYaw(node.id, node.x, node.z),
        scale: 1,
      };
      const depleted = node.remaining <= 0;
      if (node.resourceType === 'wood') {
        (depleted ? depletedW : liveW).push(transform);
      } else {
        (depleted ? depletedS : liveS).push(transform);
      }
      if (!depleted && nearbyNodeId === node.id) {
        nearby = node;
      }
    }

    return {
      liveWood: liveW,
      depletedWood: depletedW,
      liveStone: liveS,
      depletedStone: depletedS,
      nearbyNode: nearby,
    };
  }, [nodes, nearbyNodeId]);

  if (nodes.length === 0 && fxEvents.length === 0) return null;

  return (
    <group>
      <InstancedMapAssetBatch
        assetId="olive_tree"
        transforms={liveWood}
        castShadow
        receiveShadow
      />
      <InstancedMapAssetBatch
        assetId="olive_stump"
        transforms={depletedWood}
        castShadow
        receiveShadow
      />
      <InstancedMapAssetBatch
        assetId="limestone_boulder"
        transforms={liveStone}
        castShadow
        receiveShadow
      />
      <InstancedMapAssetBatch
        assetId="boulder_rubble"
        transforms={depletedStone}
        receiveShadow
      />

      <ResourceTransformFx events={fxEvents} onComplete={handleFxComplete} />

      {nearbyNode && (
        <group position={[nearbyNode.x, 0, nearbyNode.z]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.045, 0]}>
            <ringGeometry
              args={[
                nearbyNode.resourceType === 'wood' ? 0.9 : 1.15,
                nearbyNode.resourceType === 'wood' ? 1.15 : 1.4,
                24,
              ]}
            />
            <meshBasicMaterial color="#22c55e" transparent opacity={0.9} />
          </mesh>
          <Html
            position={[
              0,
              nearbyNode.resourceType === 'wood'
                ? SURVIVAL_MAP_CONSTANTS.WOOD_LIVE_HEIGHT + 0.35
                : SURVIVAL_MAP_CONSTANTS.STONE_LIVE_HEIGHT + 0.45,
              0,
            ]}
            center
            distanceFactor={16}
            style={{ pointerEvents: 'none' }}
          >
            <div
              style={{
                padding: '2px 8px',
                borderRadius: '6px',
                background: 'rgba(15, 23, 42, 0.92)',
                border: '1.5px solid #22c55e',
                color: '#dcfce7',
                fontSize: '11px',
                fontWeight: 700,
                whiteSpace: 'nowrap',
              }}
            >
              [E] {nearbyNode.resourceType === 'wood' ? 'Chop' : 'Mine'} {nearbyNode.label} ({nearbyNode.remaining}/{nearbyNode.maxAmount})
            </div>
          </Html>
        </group>
      )}
    </group>
  );
}
