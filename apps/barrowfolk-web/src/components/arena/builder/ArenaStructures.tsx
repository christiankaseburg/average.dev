import type { ThreeEvent } from '@react-three/fiber';
import {
  getBuildableDefinition,
  type PlacedStructureSnapshot,
} from '@average.dev/barrowfolk-shared';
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
    </group>
  );
}
