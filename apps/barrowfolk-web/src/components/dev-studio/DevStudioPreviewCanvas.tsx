import {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
  type WheelEvent,
} from 'react';
import { Flex, Spinner, Text } from '@chakra-ui/react';
import { Grid, OrbitControls, useGLTF } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  SURVIVAL_MAP_CONSTANTS,
  SURVIVAL_MAP_LAYOUT,
  createDefaultLoadout,
  type BuildableDefinition,
  type EquipmentLoadout,
  type NpcAction,
  type NpcDefinition,
  type NpcType,
  type PlayerAction,
  type ResourceNodeSnapshot,
  type WeaponType,
} from '@average.dev/barrowfolk-shared';
import {
  DEV_STUDIO_PLAYER_RIGS,
  type DevStudioCategory,
  type DevStudioMapAssetId,
  type DevStudioPlayerRigId,
} from '../../hooks/useDevStudio';
import { ArenaGround } from '../arena/ArenaGround';
import {
  BuildableVisual,
  type BuildableRenderMode,
} from '../arena/builder/BuildableVisual';
import {
  ACTIVE_CHARACTER_VARIANT,
  CHARACTER_MODEL_URL,
  buildUnifiedCharacterRig,
  applyCharacterAppearance,
  extractStaticItemGroup,
  type CharacterModelVariant,
} from '../arena/character/characterAssets';
import {
  THUMBNAIL_BASE_PADDING,
  type ThumbnailDisplayProfile,
  type ThumbnailItemEntry,
} from '../arena/character/itemThumbnails';
import { useCharacterAssets } from '../arena/character/useCharacterAssets';
import { InstancedMapAssetBatch } from '../arena/map/InstancedMapAssetBatch';
import { SurvivalMapLayer } from '../arena/map/SurvivalMapLayer';
import type { MapAssetId } from '../arena/map/mapAssets';
import {
  getNpcVisualDefinition,
  normalizeNpcScene,
  resolveNpcClips,
} from '../arena/npc/npcAssets';
import { GorlockEffects } from '../arena/npc/GorlockEffects';
import { ArenaResourceNodes } from '../arena/resources/ArenaResourceNodes';

export interface DevStudioPreviewCanvasProps {
  category: DevStudioCategory;
  // Items
  item: ThumbnailItemEntry;
  profile: ThumbnailDisplayProfile;
  onNudgeRotation: (dxRad: number, dyRad: number) => void;
  onZoomChange: (zoom: number) => void;
  // Player
  playerRigId: DevStudioPlayerRigId;
  playerAction: PlayerAction;
  playerWeapon: WeaponType;
  playerEquipment: EquipmentLoadout;
  // NPC
  npcDef: NpcDefinition;
  npcTargetHeight: number;
  npcAction: NpcAction;
  onNpcAnimationsLoaded?: (npcId: NpcType, actions: NpcAction[]) => void;
  // Object
  objectDef: BuildableDefinition;
  objectRenderMode: BuildableRenderMode;
  // Map
  mapAsset: DevStudioMapAssetId;
  mapArenaSize: number;
  resourceDepleted: boolean;
  showScaleRuler?: boolean;
  transformFxSeq?: number;
  onReady?: () => void;
}

class StudioErrorBoundary extends Component<
  { fallback: ReactNode; onError?: () => void; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(): void {
    this.props.onError?.();
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function PreviewItemMesh({
  item,
  profile,
  onReady,
}: {
  item: ThumbnailItemEntry;
  profile: ThumbnailDisplayProfile;
  onReady?: () => void;
}) {
  const { browDrawScene, swordScene } = useCharacterAssets();
  const { camera } = useThree();
  const meshKey = item.meshNames.join('|');

  useEffect(() => {
    onReady?.();
  }, [onReady]);

  const centeredGroup = useMemo(() => {
    const extracted = extractStaticItemGroup(
      browDrawScene,
      swordScene,
      item.meshNames,
      1.0
    );
    const inner = extracted.children[0];
    if (!inner || inner.children.length === 0) return null;

    extracted.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(extracted);
    const center = new THREE.Vector3();
    bounds.getCenter(center);
    extracted.position.sub(center);
    return extracted;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [browDrawScene, swordScene, meshKey]);

  const pivot = useMemo(() => new THREE.Group(), []);

  useEffect(() => {
    pivot.clear();
    if (!centeredGroup) return;

    pivot.add(centeredGroup);
    pivot.position.set(0, 0, 0);
    pivot.rotation.set(
      profile.rotation[0],
      profile.rotation[1],
      profile.rotation[2]
    );
    pivot.updateMatrixWorld(true);

    const bounds = new THREE.Box3().setFromObject(pivot);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    bounds.getCenter(center);
    bounds.getSize(size);
    pivot.position.sub(center);

    if (camera instanceof THREE.OrthographicCamera) {
      const halfExtent =
        (Math.max(size.x, size.y, 0.01) * 0.5 * THUMBNAIL_BASE_PADDING) /
        Math.max(0.25, profile.zoom);
      camera.left = -halfExtent;
      camera.right = halfExtent;
      camera.top = halfExtent;
      camera.bottom = -halfExtent;
      camera.position.set(0, 0, 5);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
    }
  }, [pivot, centeredGroup, profile, camera]);

  if (!centeredGroup) return null;
  return <primitive object={pivot} />;
}

function StudioPlayerRig({
  modelUrl = CHARACTER_MODEL_URL,
  variant = ACTIVE_CHARACTER_VARIANT,
  action,
  weapon,
  equipment,
  onReady,
}: {
  modelUrl?: string;
  variant?: CharacterModelVariant;
  action: PlayerAction;
  weapon: WeaponType;
  equipment: EquipmentLoadout;
  onReady?: () => void;
}) {
  const { browDrawScene, swordScene, baseCharacterScene, clipsByAction } =
    useCharacterAssets(modelUrl);

  useEffect(() => {
    onReady?.();
  }, [onReady]);

  const rig = useMemo(
    () => buildUnifiedCharacterRig(browDrawScene, swordScene, baseCharacterScene),
    [browDrawScene, swordScene, baseCharacterScene]
  );
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);

  useEffect(() => {
    const mixer = new THREE.AnimationMixer(rig.root);
    mixerRef.current = mixer;
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(rig.root);
      mixerRef.current = null;
    };
  }, [rig]);

  useEffect(() => {
    applyCharacterAppearance(rig.meshByName, equipment, weapon, action, true, variant);
  }, [rig, equipment, weapon, action, variant]);

  useEffect(() => {
    const mixer = mixerRef.current;
    const clip = clipsByAction[action] ?? clipsByAction.idle;
    if (!mixer || !clip) return;
    mixer.stopAllAction();
    const animAction = mixer.clipAction(clip);
    animAction.reset().setLoop(THREE.LoopRepeat, Infinity).play();
  }, [rig, clipsByAction, action]);

  useFrame((_, delta) => {
    mixerRef.current?.update(delta);
  });

  return <primitive object={rig.root} />;
}

function StaticPlayerModelPreview({
  modelUrl,
  onReady,
}: {
  modelUrl: string;
  onReady?: () => void;
}) {
  const gltf = useGLTF(modelUrl, false, true);

  useEffect(() => {
    onReady?.();
  }, [onReady]);

  const clonedScene = useMemo(() => {
    const clone = gltf.scene.clone(true);
    clone.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    return clone;
  }, [gltf.scene]);

  return <primitive object={clonedScene} />;
}

function GltfNpcPreview({
  npcDef,
  targetHeight,
  action,
  onAnimationsLoaded,
  onReady,
}: {
  npcDef: NpcDefinition;
  targetHeight: number;
  action: NpcAction;
  onAnimationsLoaded?: (npcId: NpcType, actions: NpcAction[]) => void;
  onReady?: () => void;
}) {
  const gltf = useGLTF(npcDef.modelUrl, false, true);
  const visualDef = getNpcVisualDefinition(npcDef.id);
  const group = useMemo(
    () => normalizeNpcScene(gltf.scene, targetHeight),
    [gltf.scene, targetHeight]
  );
  const { clipsByAction, availableActions } = useMemo(
    () => resolveNpcClips(gltf.animations, visualDef.animations),
    [gltf.animations, visualDef.animations]
  );
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);

  useEffect(() => {
    onReady?.();
  }, [onReady]);

  useEffect(() => {
    onAnimationsLoaded?.(npcDef.id, availableActions);
  }, [onAnimationsLoaded, npcDef.id, availableActions]);

  useEffect(() => {
    if (availableActions.length === 0) {
      mixerRef.current = null;
      return;
    }
    const mixer = new THREE.AnimationMixer(group);
    mixerRef.current = mixer;
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(group);
      mixerRef.current = null;
    };
  }, [group, availableActions.length]);

  useEffect(() => {
    const mixer = mixerRef.current;
    const clip = clipsByAction[action] ?? clipsByAction.idle;
    if (!mixer || !clip) return;
    mixer.stopAllAction();
    const animAction = mixer.clipAction(clip);
    animAction.reset().setLoop(THREE.LoopRepeat, Infinity).play();
  }, [group, clipsByAction, action]);

  useFrame((_, delta) => {
    mixerRef.current?.update(delta);
  });

  return (
    <>
      <primitive object={group} />
      {npcDef.id === 'gorlock_boss' && (
        <GorlockEffects
          targetGroup={group}
          action={action}
          isAlive={action !== 'dead'}
        />
      )}
    </>
  );
}

function FacingArrow() {
  return (
    <group position={[0, 0.02, 0]}>
      <mesh position={[0, 0, 0.8]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.03, 0.03, 1.2, 8]} />
        <meshBasicMaterial color="#2f5d3a" />
      </mesh>
      <mesh position={[0, 0, 1.5]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.12, 0.28, 8]} />
        <meshBasicMaterial color="#2f5d3a" />
      </mesh>
    </group>
  );
}

function TurntablePedestal({ gridSize = 1 }: { gridSize?: number }) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <planeGeometry args={[20, 20]} />
        <meshStandardMaterial color="#ebe0c9" roughness={0.95} metalness={0} />
      </mesh>
      <Grid
        position={[0, 0.002, 0]}
        args={[20, 20]}
        cellSize={gridSize}
        cellThickness={0.6}
        cellColor="#b9a482"
        sectionSize={gridSize * 2}
        sectionThickness={1.2}
        sectionColor="#7a6244"
        fadeDistance={16}
        fadeStrength={1}
        infiniteGrid={false}
      />
    </group>
  );
}

function LoadingOverlay({ label }: { label: string }) {
  return (
    <Flex
      position="absolute"
      inset={0}
      bg="#f5e9d3"
      direction="column"
      align="center"
      justify="center"
      gap={3}
      zIndex={5}
      data-testid="studio-preview-loading"
    >
      <Spinner size="lg" color="#2f5d3a" />
      <Text fontSize="sm" fontWeight="600" color="#52402d">
        {label}
      </Text>
    </Flex>
  );
}

export function DevStudioPreviewCanvas(props: DevStudioPreviewCanvasProps) {
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const [readyKeys, setReadyKeys] = useState<ReadonlySet<string>>(() => new Set());
  const { onReady, onNpcAnimationsLoaded, npcDef } = props;

  const activePlayerRig =
    DEV_STUDIO_PLAYER_RIGS.find((rig) => rig.id === props.playerRigId) ??
    DEV_STUDIO_PLAYER_RIGS[0];

  const previewLoadKey =
    props.category === 'items'
      ? 'items'
      : props.category === 'player'
        ? `player:${props.playerRigId}`
        : props.category === 'npc'
          ? `npc:${props.npcDef.id}`
          : props.category === 'object'
            ? `object:${props.objectDef.id}`
            : null;

  const loadingLabel =
    props.category === 'items'
      ? 'Loading 3D item…'
      : props.category === 'player'
        ? `Loading ${activePlayerRig.label}…`
        : props.category === 'npc'
          ? `Loading ${props.npcDef.label}…`
          : `Loading ${props.objectDef.label}…`;

  const markKeyReady = useCallback(
    (key: string) => {
      setReadyKeys((prev) => {
        if (prev.has(key)) return prev;
        const next = new Set(prev);
        next.add(key);
        return next;
      });
      onReady?.();
    },
    [onReady]
  );

  const handlePreviewReady = useCallback(() => {
    if (previewLoadKey) {
      markKeyReady(previewLoadKey);
    }
  }, [markKeyReady, previewLoadKey]);

  const handleNpcError = useCallback(() => {
    onNpcAnimationsLoaded?.(npcDef.id, []);
    markKeyReady(`npc:${npcDef.id}`);
  }, [onNpcAnimationsLoaded, npcDef.id, markKeyReady]);

  const isPreviewLoading =
    previewLoadKey !== null && !readyKeys.has(previewLoadKey);

  const survivalPreviewNodes: ResourceNodeSnapshot[] = useMemo(
    () =>
      SURVIVAL_MAP_LAYOUT.resourceSpots.map((spot) => ({
        id: spot.id,
        resourceType: spot.resourceType,
        label: spot.label,
        x: spot.x,
        z: spot.z,
        remaining: props.resourceDepleted ? 0 : 6,
        maxAmount: 6,
      })),
    [props.resourceDepleted]
  );

  if (props.category === 'items') {
    const handlePointerDown = (event: PointerEvent<HTMLDivElement>): void => {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      dragRef.current = { x: event.clientX, y: event.clientY };
    };

    const handlePointerMove = (event: PointerEvent<HTMLDivElement>): void => {
      if (!dragRef.current) return;
      const dx = event.clientX - dragRef.current.x;
      const dy = event.clientY - dragRef.current.y;
      dragRef.current = { x: event.clientX, y: event.clientY };
      props.onNudgeRotation(dy * 0.012, dx * 0.012);
    };

    const handlePointerUp = (): void => {
      dragRef.current = null;
    };

    const handleWheel = (event: WheelEvent<HTMLDivElement>): void => {
      event.preventDefault();
      const delta = event.deltaY < 0 ? 0.08 : -0.08;
      props.onZoomChange(props.profile.zoom + delta);
    };

    return (
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          cursor: 'grab',
          touchAction: 'none',
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
      >
        <Canvas
          key="studio-items-canvas"
          orthographic
          dpr={[1, 2]}
          camera={{ position: [0, 0, 5], near: 0.1, far: 20, zoom: 1 }}
          style={{ width: '100%', height: '100%', display: 'block' }}
        >
          <ambientLight intensity={1.35} />
          <directionalLight position={[2.2, 3.2, 3.0]} intensity={1.65} color="#ffffff" />
          <directionalLight position={[-2.0, 1.2, -2.2]} intensity={0.95} color="#e2e8f0" />
          <Suspense fallback={null}>
            <PreviewItemMesh
              item={props.item}
              profile={props.profile}
              onReady={handlePreviewReady}
            />
          </Suspense>
        </Canvas>
        {isPreviewLoading && <LoadingOverlay label={loadingLabel} />}
      </div>
    );
  }

  const isFullMapView =
    props.mapAsset === 'survival_map' || props.mapAsset === 'arena_ground';
  const isResourceNodeView =
    props.mapAsset === 'wood_node' || props.mapAsset === 'stone_node';

  const camPos: [number, number, number] =
    props.category === 'map'
      ? props.mapAsset === 'survival_map'
        ? [52, 46, 52]
        : props.mapAsset === 'arena_ground'
          ? [props.mapArenaSize * 0.8, props.mapArenaSize * 0.65, props.mapArenaSize * 0.8]
          : props.mapAsset === 'border_cliff'
            ? [5.2, 3.2, 5.2]
            : [4.2, 3.0, 4.4]
      : props.category === 'object'
        ? [4.2, 3.0, 4.6]
        : props.category === 'npc'
          ? [2.6, Math.max(1.8, props.npcTargetHeight * 0.85), 3.6]
          : [0, 1.5, 3.6];

  const orbitTarget: [number, number, number] =
    props.category === 'npc'
      ? [0, props.npcTargetHeight * 0.48, 0]
      : props.category === 'object'
        ? [0, props.objectDef.footprint.height * 0.45, 0]
        : props.category === 'map'
          ? [0, isFullMapView ? 0 : 1.0, 0]
          : [0, 0.9, 0];

  const previewNode: ResourceNodeSnapshot = {
    id: 'preview-node',
    resourceType: props.mapAsset === 'stone_node' ? 'stone' : 'wood',
    label: props.mapAsset === 'stone_node' ? 'Stone Boulder' : 'Timber Tree',
    x: 0,
    z: 0,
    remaining: props.resourceDepleted ? 0 : 6,
    maxAmount: 6,
  };

  const rulerOffsetX = props.mapAsset === 'border_cliff' ? 2.75 : 1.65;
  const shouldShowRuler = Boolean(props.showScaleRuler) && !isFullMapView;

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <Canvas
        key={`studio-${props.category}-${props.mapAsset}`}
        shadows
        dpr={[1, 2]}
        camera={{ position: camPos, fov: 36, near: 0.1, far: 160 }}
        style={{ width: '100%', height: '100%', display: 'block' }}
      >
        <color attach="background" args={['#f5e9d3']} />
        <hemisphereLight args={['#fffaf0', '#d6c3a1', 1.15]} />
        <directionalLight
          position={[4.5, 7, 5]}
          intensity={1.55}
          castShadow
          shadow-mapSize={[1024, 1024]}
        />
        <directionalLight position={[-4, 3, -3.5]} intensity={0.75} color="#e5edd9" />

        {props.category === 'player' && (
          <>
            <TurntablePedestal gridSize={1} />
            <FacingArrow />
            <Suspense fallback={null}>
              {activePlayerRig.rigged ? (
                <StudioPlayerRig
                  key={activePlayerRig.id}
                  modelUrl={activePlayerRig.modelUrl}
                  variant={activePlayerRig.variant}
                  action={props.playerAction}
                  weapon={props.playerWeapon}
                  equipment={props.playerEquipment}
                  onReady={handlePreviewReady}
                />
              ) : (
                <StaticPlayerModelPreview
                  modelUrl={activePlayerRig.modelUrl}
                  onReady={handlePreviewReady}
                />
              )}
            </Suspense>
          </>
        )}

        {props.category === 'npc' && (
          <>
            <TurntablePedestal gridSize={1} />
            <FacingArrow />
            <StudioErrorBoundary
              key={`npc:${props.npcDef.id}`}
              fallback={null}
              onError={handleNpcError}
            >
              <Suspense fallback={null}>
                <GltfNpcPreview
                  npcDef={props.npcDef}
                  targetHeight={props.npcTargetHeight}
                  action={props.npcAction}
                  onAnimationsLoaded={props.onNpcAnimationsLoaded}
                  onReady={handlePreviewReady}
                />
              </Suspense>
            </StudioErrorBoundary>
          </>
        )}

        {props.category === 'object' && (
          <>
            <TurntablePedestal gridSize={1} />
            <BuildableVisual
              key={`object:${props.objectDef.id}`}
              definition={props.objectDef}
              renderMode={props.objectRenderMode}
              wireframeColor={
                props.objectRenderMode === 'wireframe-selected' ? '#f59e0b' : '#22c55e'
              }
              onReady={handlePreviewReady}
              loadingFallback={null}
            />
          </>
        )}

        {props.category === 'map' &&
          (props.mapAsset === 'survival_map' ? (
            <>
              <ArenaGround
                arenaSize={SURVIVAL_MAP_CONSTANTS.MAP_SIZE}
                variant="survival"
                showGrid
                hidePerimeterCurbs
              />
              <SurvivalMapLayer />
              <ArenaResourceNodes nodes={survivalPreviewNodes} />
            </>
          ) : props.mapAsset === 'arena_ground' ? (
            <ArenaGround arenaSize={props.mapArenaSize} />
          ) : (
            <>
              <TurntablePedestal gridSize={2} />
              <FacingArrow />
              {isResourceNodeView ? (
                <ArenaResourceNodes
                  nodes={[previewNode]}
                  previewTransformSeq={props.transformFxSeq}
                />
              ) : (
                <InstancedMapAssetBatch
                  assetId={props.mapAsset as MapAssetId}
                  transforms={[{ x: 0, y: 0, z: 0, rotationY: 0, scale: 1 }]}
                  castShadow
                  receiveShadow
                />
              )}
              {shouldShowRuler && (
                <group position={[rulerOffsetX, 0, 0]}>
                  <Suspense fallback={null}>
                    <StudioPlayerRig
                      action="idle"
                      weapon="sword"
                      equipment={createDefaultLoadout()}
                    />
                  </Suspense>
                </group>
              )}
            </>
          ))}

        <OrbitControls
          enablePan={props.category === 'map' && props.mapAsset === 'survival_map'}
          minDistance={1.5}
          maxDistance={props.category === 'map' ? 120 : 12}
          maxPolarAngle={Math.PI * 0.49}
          target={orbitTarget}
        />
      </Canvas>
      {isPreviewLoading && <LoadingOverlay label={loadingLabel} />}
    </div>
  );
}
