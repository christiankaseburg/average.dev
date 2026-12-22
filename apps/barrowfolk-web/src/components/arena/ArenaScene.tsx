import { useMemo, useRef, type MouseEvent, type PointerEvent, type RefObject, Suspense } from 'react';
import { Html } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  SURVIVAL_MAP_CONSTANTS,
  buildSurvivalObstacleCircles,
  countLootableItems,
  getBuildableDefinition,
  getGameModeDefinition,
  type ArenaItemSnapshot,
  type GameType,
  type NpcSnapshot,
  type PlacedStructureSnapshot,
  type PlayerSnapshot,
  type ProjectileSnapshot,
  type ResourceNodeSnapshot,
} from '@average.dev/barrowfolk-shared';
import type { PlaygroundSpawnTarget } from '../../pages/game/BuilderPanel';
import { ArenaContainmentBox } from './ArenaContainmentBox';
import { ArenaGround } from './ArenaGround';
import { ArenaProjectiles } from './ArenaProjectiles';
import { CursorAimTracker } from './CursorAimTracker';
import { FollowCamera } from './FollowCamera';
import { ArenaStructures } from './builder/ArenaStructures';
import { BuilderPlacementPreview } from './builder/BuilderPlacementPreview';
import { CharacterPlayer } from './character/CharacterPlayer';
import { ItemThumbnailBaker } from './character/ItemThumbnailBaker';
import { SurvivalMapLayer } from './map/SurvivalMapLayer';
import { ArenaNpcs } from './npc/ArenaNpcs';
import { ArenaPickups } from './pickups/ArenaPickups';
import { ArenaResourceNodes } from './resources/ArenaResourceNodes';

export interface ArenaSceneProps {
  arenaSize: number;
  gameType?: GameType;
  players: PlayerSnapshot[];
  items: ArenaItemSnapshot[];
  nearbyItemId: string | null;
  nearbyLootSessionId?: string | null;
  nearbyResourceNodeId?: string | null;
  projectiles: ProjectileSnapshot[];
  structures?: PlacedStructureSnapshot[];
  resourceNodes?: ResourceNodeSnapshot[];
  npcs?: NpcSnapshot[];
  localSessionId: string;
  playersRef: RefObject<Map<string, PlayerSnapshot>>;
  projectilesRef: RefObject<Map<string, ProjectileSnapshot>>;
  npcsRef?: RefObject<Map<string, NpcSnapshot>>;
  localAimYawRef?: RefObject<number | null>;
  cameraYawRef?: RefObject<number>;
  isBuilderOpen?: boolean;
  armedBuildableId?: string | null;
  activeSpawnTarget?: PlaygroundSpawnTarget | null;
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
  onBuilderConfirmSpawn?: (x: number, z: number) => void;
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

function PlayerShadowLight({
  localSessionId,
  playersRef,
  shadowMapSize,
  shadowHalfExtent,
}: {
  localSessionId: string;
  playersRef: RefObject<Map<string, PlayerSnapshot>>;
  shadowMapSize: number;
  shadowHalfExtent: number;
}) {
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);

  useFrame(() => {
    const light = lightRef.current;
    if (!light) return;
    const localPlayer = playersRef.current?.get(localSessionId);
    const px = localPlayer?.x ?? 0;
    const pz = localPlayer?.z ?? 0;
    light.position.set(px + 20, 32, pz + 18);
    target.position.set(px, 0, pz);
    target.updateMatrixWorld();
  });

  return (
    <>
      <primitive object={target} />
      <directionalLight
        ref={lightRef}
        target={target}
        position={[20, 32, 18]}
        intensity={1.15}
        castShadow
        shadow-bias={-0.0005}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-camera-left={-shadowHalfExtent}
        shadow-camera-right={shadowHalfExtent}
        shadow-camera-top={shadowHalfExtent}
        shadow-camera-bottom={-shadowHalfExtent}
      />
    </>
  );
}

export function ArenaScene({
  arenaSize,
  gameType = 'battle_royale',
  players,
  items,
  nearbyItemId,
  nearbyLootSessionId = null,
  nearbyResourceNodeId = null,
  projectiles,
  structures = [],
  resourceNodes = [],
  npcs = [],
  localSessionId,
  playersRef,
  projectilesRef,
  npcsRef,
  localAimYawRef,
  cameraYawRef,
  isBuilderOpen = false,
  armedBuildableId = null,
  activeSpawnTarget = null,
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
  onBuilderConfirmSpawn,
  onBuilderSelectStructure,
  onBuilderCancelAction,
}: ArenaSceneProps) {
  const fallbackAimYawRef = useRef<number | null>(null);
  const fallbackNpcsRef = useRef<Map<string, NpcSnapshot>>(new Map());
  const aimYawRef = localAimYawRef ?? fallbackAimYawRef;
  const effectiveNpcsRef = npcsRef ?? fallbackNpcsRef;
  const isSurvival = getGameModeDefinition(gameType).mapVariant === 'survival';
  const useSurvivalMapLayout =
    isSurvival && arenaSize === SURVIVAL_MAP_CONSTANTS.MAP_SIZE;

  const isMobileViewport = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    return coarse || window.innerWidth < 768;
  }, []);

  const obstacles = useMemo(
    () =>
      isSurvival
        ? buildSurvivalObstacleCircles(resourceNodes, useSurvivalMapLayout)
        : [],
    [isSurvival, resourceNodes, useSurvivalMapLayout]
  );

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
        cursor: isBuilderOpen
          ? activeDefinition || activeSpawnTarget
            ? 'copy'
            : 'pointer'
          : 'crosshair',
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
        dpr={isMobileViewport ? [1, 1.5] : [1, 2]}
        camera={{ position: [14, 18, 14], fov: 32, near: 0.1, far: isSurvival ? 240 : 180 }}
        style={{ width: '100%', height: '100%', display: 'block' }}
      >
        <color attach="background" args={[isSurvival ? '#dfd9c7' : '#eef2f6']} />
        <fog
          attach="fog"
          args={isSurvival ? ['#dfd9c7', 52, 130] : ['#eef2f6', 38, 100]}
        />

        <ambientLight intensity={0.75} />
        <hemisphereLight
          args={isSurvival ? ['#fffaf0', '#8f9468', 0.7] : ['#ffffff', '#cbd5e1', 0.65]}
        />
        <PlayerShadowLight
          localSessionId={localSessionId}
          playersRef={playersRef}
          shadowMapSize={isMobileViewport ? 1024 : 2048}
          shadowHalfExtent={isSurvival ? 28 : 35}
        />

        <ArenaGround
          arenaSize={arenaSize}
          variant={isSurvival ? 'survival' : 'arena'}
          showGrid={!isSurvival || isBuilderOpen}
          hidePerimeterCurbs={useSurvivalMapLayout}
        />
        <ArenaContainmentBox
          arenaSize={arenaSize}
          showWireframe={Boolean(builderWireframeAll)}
        />
        {useSurvivalMapLayout && <SurvivalMapLayer />}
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
            activeSpawnTarget={activeSpawnTarget}
            movingStructureId={movingStructureId}
            existingStructures={structures}
            playersRef={playersRef}
            obstacles={obstacles}
            arenaSize={arenaSize}
            gridSize={builderGridSize}
            chainSnapEnabled={builderChainSnapEnabled}
            manualRotationY={builderRotationY}
            onConfirmPlace={(x, z, rot) => onBuilderConfirmPlace?.(x, z, rot)}
            onConfirmSpawn={(x, z) => onBuilderConfirmSpawn?.(x, z)}
            onClearSelection={() => onBuilderSelectStructure?.(null)}
          />
        )}
        <ArenaResourceNodes
          nodes={resourceNodes}
          nearbyNodeId={nearbyResourceNodeId}
        />
        <ArenaNpcs npcs={npcs} npcsRef={effectiveNpcsRef} />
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
