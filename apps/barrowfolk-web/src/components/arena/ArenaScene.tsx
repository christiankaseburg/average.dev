import { useRef, type MouseEvent, type PointerEvent, type RefObject, Suspense } from 'react';
import { Html } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import {
  countLootableItems,
  getBuildableDefinition,
  type ArenaItemSnapshot,
  type PlacedStructureSnapshot,
  type PlayerSnapshot,
  type ProjectileSnapshot,
} from '@average.dev/barrowfolk-shared';
import { ArenaGround } from './ArenaGround';
import { ArenaProjectiles } from './ArenaProjectiles';
import { CursorAimTracker } from './CursorAimTracker';
import { FollowCamera } from './FollowCamera';
import { ArenaStructures } from './builder/ArenaStructures';
import { BuilderPlacementPreview } from './builder/BuilderPlacementPreview';
import { CharacterPlayer } from './character/CharacterPlayer';
import { ItemThumbnailBaker } from './character/ItemThumbnailBaker';
import { ArenaPickups } from './pickups/ArenaPickups';

export interface ArenaSceneProps {
  arenaSize: number;
  players: PlayerSnapshot[];
  items: ArenaItemSnapshot[];
  nearbyItemId: string | null;
  nearbyLootSessionId?: string | null;
  projectiles: ProjectileSnapshot[];
  structures?: PlacedStructureSnapshot[];
  localSessionId: string;
  playersRef: RefObject<Map<string, PlayerSnapshot>>;
  projectilesRef: RefObject<Map<string, ProjectileSnapshot>>;
  localAimYawRef?: RefObject<number | null>;
  cameraYawRef?: RefObject<number>;
  isBuilderOpen?: boolean;
  armedBuildableId?: string | null;
  selectedStructureId?: string | null;
  movingStructureId?: string | null;
  builderGridSize?: number | null;
  builderChainSnapEnabled?: boolean;
  builderRotationY?: number;
  builderWireframeAll?: boolean;
  onAimChange?: (yaw: number) => void;
  onCameraYawChange?: (yaw: number) => void;
  onAttackStart?: () => void;
  onAttackRelease?: () => void;
  onBuilderConfirmPlace?: (x: number, z: number, rotationY: number) => void;
  onBuilderSelectStructure?: (structureId: string | null) => void;
  onBuilderCancelAction?: () => void;
}

function CharacterLoadingFallback() {
  return (
    <Html center style={{ pointerEvents: 'none' }}>
      <div
        style={{
          padding: '8px 14px',
          borderRadius: '10px',
          background: 'rgba(15, 23, 42, 0.94)',
          border: '1px solid rgba(245, 158, 11, 0.65)',
          color: '#fef3c7',
          fontSize: '13px',
          fontWeight: 600,
          fontFamily: 'Inter, system-ui, sans-serif',
          whiteSpace: 'nowrap',
        }}
      >
        Loading character models…
      </div>
    </Html>
  );
}

export function ArenaScene({
  arenaSize,
  players,
  items,
  nearbyItemId,
  nearbyLootSessionId = null,
  projectiles,
  structures = [],
  localSessionId,
  playersRef,
  projectilesRef,
  localAimYawRef,
  cameraYawRef,
  isBuilderOpen = false,
  armedBuildableId = null,
  selectedStructureId = null,
  movingStructureId = null,
  builderGridSize = 2,
  builderChainSnapEnabled = true,
  builderRotationY = 0,
  builderWireframeAll = false,
  onAimChange,
  onCameraYawChange,
  onAttackStart,
  onAttackRelease,
  onBuilderConfirmPlace,
  onBuilderSelectStructure,
  onBuilderCancelAction,
}: ArenaSceneProps) {
  const fallbackAimYawRef = useRef<number | null>(null);
  const aimYawRef = localAimYawRef ?? fallbackAimYawRef;

  const movingStructure = movingStructureId
    ? structures.find((s) => s.id === movingStructureId)
    : undefined;
  const activeBlueprintId = movingStructure?.buildableId ?? armedBuildableId;
  const activeDefinition = activeBlueprintId
    ? (getBuildableDefinition(activeBlueprintId) ?? null)
    : null;

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return;
    if (isBuilderOpen) return;
    onAttackStart?.();
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return;
    if (isBuilderOpen) return;
    onAttackRelease?.();
  };

  const handleContextMenu = (event: MouseEvent<HTMLDivElement>): void => {
    if (!isBuilderOpen) return;
    event.preventDefault();
    onBuilderCancelAction?.();
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        cursor: isBuilderOpen ? (activeDefinition ? 'copy' : 'pointer') : 'crosshair',
      }}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onContextMenu={handleContextMenu}
      onMouseDown={(event) => {
        if (event.button === 1) event.preventDefault();
      }}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [14, 18, 14], fov: 32, near: 0.1, far: 180 }}
        style={{ width: '100%', height: '100%', display: 'block' }}
      >
        <color attach="background" args={['#eef2f6']} />
        <fog attach="fog" args={['#eef2f6', 38, 100]} />

        <ambientLight intensity={0.75} />
        <hemisphereLight args={['#ffffff', '#cbd5e1', 0.65]} />
        <directionalLight
          position={[20, 32, 18]}
          intensity={1.15}
          castShadow
          shadow-bias={-0.0005}
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-35}
          shadow-camera-right={35}
          shadow-camera-top={35}
          shadow-camera-bottom={-35}
        />

        <ArenaGround arenaSize={arenaSize} />
        <ArenaStructures
          structures={structures}
          isBuilderOpen={isBuilderOpen}
          canSelectPlaced={!activeDefinition}
          selectedStructureId={selectedStructureId}
          movingStructureId={movingStructureId}
          wireframeAll={builderWireframeAll}
          onSelectStructure={(id) => onBuilderSelectStructure?.(id)}
        />
        {isBuilderOpen && (
          <BuilderPlacementPreview
            activeDefinition={activeDefinition}
            movingStructureId={movingStructureId}
            existingStructures={structures}
            playersRef={playersRef}
            arenaSize={arenaSize}
            gridSize={builderGridSize}
            chainSnapEnabled={builderChainSnapEnabled}
            manualRotationY={builderRotationY}
            onConfirmPlace={(x, z, rot) => onBuilderConfirmPlace?.(x, z, rot)}
            onClearSelection={() => onBuilderSelectStructure?.(null)}
          />
        )}
        <ArenaPickups items={items} nearbyItemId={nearbyItemId} />
        <ArenaProjectiles projectiles={projectiles} projectilesRef={projectilesRef} />
        <FollowCamera
          localSessionId={localSessionId}
          playersRef={playersRef}
          cameraYawRef={cameraYawRef}
          onCameraYawChange={onCameraYawChange}
        />
        <CursorAimTracker
          localSessionId={localSessionId}
          playersRef={playersRef}
          localAimYawRef={aimYawRef}
          onAimChange={onAimChange}
          hideReticle={isBuilderOpen}
        />

        <Suspense fallback={<CharacterLoadingFallback />}>
          <ItemThumbnailBaker />
          {players.map((player) => (
            <CharacterPlayer
              key={player.sessionId}
              sessionId={player.sessionId}
              name={player.name}
              isHost={player.isHost}
              isLocal={player.sessionId === localSessionId}
              health={player.health}
              maxHealth={player.maxHealth}
              isAlive={player.isAlive}
              lootCount={countLootableItems(player)}
              isNearbyLootTarget={
                !player.isAlive && nearbyLootSessionId === player.sessionId
              }
              playersRef={playersRef}
              localAimYawRef={player.sessionId === localSessionId ? aimYawRef : undefined}
            />
          ))}
        </Suspense>
      </Canvas>
    </div>
  );
}
