import { useMemo } from 'react';
import { Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import {
  computeWallJunctionPoints,
  getBuildableDefinition,
  type PlacedStructureSnapshot,
} from '@average.dev/barrowfolk-shared';
import { InstancedMapAssetBatch } from '../map/InstancedMapAssetBatch';
import type { MapInstanceTransform } from '../map/mapAssets';
import { BuildableVisual } from './BuildableVisual';

export interface ArenaStructuresProps {
  structures: PlacedStructureSnapshot[];
  isBuilderOpen: boolean;
  canSelectPlaced: boolean;
  selectedStructureId: string | null;
  movingStructureId: string | null;
  wireframeAll: boolean;
  onSelectStructure: (structureId: string) => void;
}

export function ArenaStructures({
  structures,
  isBuilderOpen,
  canSelectPlaced,
  selectedStructureId,
  movingStructureId,
  wireframeAll,
  onSelectStructure,
}: ArenaStructuresProps) {
  const { stoneJunctions, woodJunctions } = useMemo(() => {
    const points = computeWallJunctionPoints(structures, movingStructureId ?? undefined);
    const stone: MapInstanceTransform[] = [];
    const wood: MapInstanceTransform[] = [];
    for (const pt of points) {
      if (pt.buildableId === 'limestone_wall') {
        stone.push({ x: pt.x, y: 0, z: pt.z, rotationY: 0, scale: 1 });
      } else {
        wood.push({ x: pt.x, y: 0, z: pt.z, rotationY: 0, scale: 1 });
      }
    }
    return { stoneJunctions: stone, woodJunctions: wood };
  }, [structures, movingStructureId]);

  const handleStructurePointerDown = (
    event: ThreeEvent<PointerEvent>,
    structureId: string
  ): void => {
    if (!isBuilderOpen || !canSelectPlaced) return;
    if (event.button !== 0) return;
    event.stopPropagation();
    onSelectStructure(structureId);
  };

  return (
    <group>
      {structures.map((structure) => {
        if (movingStructureId === structure.id) {
          return null;
        }
        const definition = getBuildableDefinition(structure.buildableId);
        if (!definition) return null;

        const isSelected = isBuilderOpen && selectedStructureId === structure.id;
        const showWireframe = isSelected || (isBuilderOpen && wireframeAll);

        return (
          <group
            key={structure.id}
            position={[structure.x, structure.y, structure.z]}
            rotation={[0, structure.rotationY, 0]}
            onPointerDown={(event) => handleStructurePointerDown(event, structure.id)}
          >
            <BuildableVisual
              definition={definition}
              renderMode={showWireframe ? 'wireframe-selected' : 'solid'}
              wireframeColor={isSelected ? '#f59e0b' : '#38bdf8'}
            />
            {structure.maxHealth > 0 && structure.health < structure.maxHealth && (
              <Html
                position={[0, definition.footprint.height + 0.35, 0]}
                center
                distanceFactor={16}
                style={{ pointerEvents: 'none' }}
              >
                <div
                  style={{
                    width: '44px',
                    height: '6px',
                    borderRadius: '999px',
                    background: 'rgba(15, 23, 42, 0.8)',
                    border: '1px solid rgba(255,255,255,0.25)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${Math.max(0, Math.min(100, (structure.health / structure.maxHealth) * 100))}%`,
                      height: '100%',
                      background:
                        structure.health / structure.maxHealth > 0.5
                          ? '#22c55e'
                          : structure.health / structure.maxHealth > 0.25
                            ? '#f59e0b'
                            : '#ef4444',
                    }}
                  />
                </div>
              </Html>
            )}
            {isBuilderOpen && canSelectPlaced && (
              <mesh position={[0, definition.footprint.height / 2, 0]}>
                <boxGeometry
                  args={[
                    definition.footprint.width,
                    definition.footprint.height,
                    definition.footprint.depth,
                  ]}
                />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>
            )}
          </group>
        );
      })}

      {/* Automatic junction pillars sealing 45° and 90° snapped wall joints */}
      <InstancedMapAssetBatch
        assetId="wall_junction_pillar"
        transforms={stoneJunctions}
        castShadow
        receiveShadow
        disableRaycast
      />
      {woodJunctions.map((pt, idx) => (
        <mesh
          key={`wood-post-${idx}`}
          position={[pt.x, 0.47, pt.z]}
          castShadow
          receiveShadow
          raycast={() => null}
        >
          <boxGeometry args={[0.2, 0.94, 0.2]} />
          <meshStandardMaterial color="#5c3a1e" roughness={0.86} metalness={0.04} />
        </mesh>
      ))}
    </group>
  );
}
