import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flex, Spinner, Text } from '@chakra-ui/react';
import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  CharacterColorScheme,
  EquipmentLoadout,
  PlayerAction,
  WeaponType,
} from '@average.dev/barrowfolk-shared';
import type {
  AnimationPlaybackMode,
  AnimationSpeedMode,
} from '../../hooks/useCharacterCustomization';
import {
  applyCharacterAppearance,
  applyCharacterColors,
  buildUnifiedCharacterRig,
  getClipStartTime,
  getClipTimeScale,
} from '../arena/character/characterAssets';
import { ItemThumbnailBaker } from '../arena/character/ItemThumbnailBaker';
import { useCharacterAssets } from '../arena/character/useCharacterAssets';

export interface CharacterPreviewCanvasProps {
  equipment: EquipmentLoadout;
  weapon: WeaponType;
  colors: CharacterColorScheme;
  action: PlayerAction;
  playbackMode: AnimationPlaybackMode;
  speedMode: AnimationSpeedMode;
  playSeq: number;
  onReady?: () => void;
}

function resolveTimeScale(
  action: PlayerAction,
  clipDurationSec: number,
  speedMode: AnimationSpeedMode
): number {
  if (speedMode === 'game') return getClipTimeScale(action, clipDurationSec);
  if (speedMode === '0.5x') return 0.5;
  return 1;
}

function PreviewCharacterModel({
  equipment,
  weapon,
  colors,
  action,
  playbackMode,
  speedMode,
  playSeq,
  onReady,
}: CharacterPreviewCanvasProps) {
  const { browDrawScene, swordScene, baseCharacterScene, clipsByAction } =
    useCharacterAssets();

  // Fire onReady once Suspense finishes resolving and the character assets mount.
  useEffect(() => {
    onReady?.();
  }, [onReady]);
  const rig = useMemo(
    () => buildUnifiedCharacterRig(browDrawScene, swordScene, baseCharacterScene),
    [browDrawScene, swordScene, baseCharacterScene]
  );

  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsMapRef = useRef<Map<PlayerAction, THREE.AnimationAction>>(new Map());
  const activeActionRef = useRef<PlayerAction | null>(null);

  // Create and dispose mixer + actions together (StrictMode safe).
  useEffect(() => {
    const mixer = new THREE.AnimationMixer(rig.root);
    const map = new Map<PlayerAction, THREE.AnimationAction>();

    for (const [actionName, clip] of Object.entries(clipsByAction) as Array<
      [PlayerAction, THREE.AnimationClip | undefined]
    >) {
      if (!clip) continue;
      map.set(actionName, mixer.clipAction(clip));
    }

    mixerRef.current = mixer;
    actionsMapRef.current = map;
    activeActionRef.current = null;

    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(rig.root);
      mixerRef.current = null;
      actionsMapRef.current = new Map();
      activeActionRef.current = null;
    };
  }, [rig, clipsByAction]);

  // Keep equipment, weapon, and drawn/exiting arrow visibility synced.
  // Passing showReleaseArrow = true lets players watch the Blender arrow exit during Bow Release.
  useEffect(() => {
    applyCharacterAppearance(rig.meshByName, equipment, weapon, action, true);
  }, [rig, equipment, weapon, action]);

  // Apply skin, armor, and clothing color tints to cloned per-rig materials.
  useEffect(() => {
    applyCharacterColors(rig.meshByName, colors);
  }, [rig, colors]);

  // Trigger or update requested animation clip, loop mode, and speed.
  useEffect(() => {
    const actionsMap = actionsMapRef.current;
    const nextAction = actionsMap.get(action) ?? actionsMap.get('idle');
    if (!nextAction) return;

    const prevName = activeActionRef.current;
    const prevAction = prevName ? actionsMap.get(prevName) : undefined;
    const clip = nextAction.getClip();
    const startTime =
      speedMode === 'game' ? getClipStartTime(action, clip.duration) : 0;
    const timeScale = resolveTimeScale(action, clip.duration, speedMode);

    if (playbackMode === 'loop') {
      nextAction.setLoop(THREE.LoopRepeat, Infinity);
      nextAction.clampWhenFinished = false;
    } else {
      nextAction.setLoop(THREE.LoopOnce, 1);
      nextAction.clampWhenFinished = true;
    }

    const isActionSwitch = prevAction && prevAction !== nextAction;
    if (isActionSwitch) {
      prevAction.fadeOut(0.1);
      nextAction.reset();
      nextAction.time = startTime;
      nextAction
        .setEffectiveTimeScale(timeScale)
        .setEffectiveWeight(1)
        .fadeIn(0.1)
        .play();
    } else {
      nextAction.reset();
      nextAction.time = startTime;
      nextAction
        .setEffectiveTimeScale(timeScale)
        .setEffectiveWeight(1)
        .play();
    }

    activeActionRef.current = action;
  }, [rig, clipsByAction, action, playbackMode, speedMode, playSeq]);

  useFrame((_, delta) => {
    mixerRef.current?.update(delta);
  });

  return <primitive object={rig.root} />;
}

export function CharacterPreviewCanvas(props: CharacterPreviewCanvasProps) {
  const [isLoaded, setIsLoaded] = useState(false);
  const { onReady } = props;

  const handleReady = useCallback(() => {
    setIsLoaded(true);
    onReady?.();
  }, [onReady]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 1.35, 3.6], fov: 36 }}
        style={{ width: '100%', height: '100%', display: 'block' }}
      >
        <color attach="background" args={['#f5e9d3']} />
        <fog attach="fog" args={['#f5e9d3', 8, 22]} />

        <hemisphereLight args={['#fffaf0', '#d6c3a1', 1.15]} />
        <directionalLight
          position={[3.5, 6, 4.5]}
          intensity={1.5}
          castShadow
          shadow-mapSize={[1024, 1024]}
        />
        <directionalLight position={[-3.5, 3, -3.5]} intensity={0.7} color="#e5edd9" />

        {/* Pedestal & ground plane */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
          <planeGeometry args={[28, 28]} />
          <meshStandardMaterial color="#ebe0c9" roughness={0.95} metalness={0} />
        </mesh>
        <mesh position={[0, -0.015, 0]} receiveShadow>
          <cylinderGeometry args={[1.05, 1.18, 0.03, 48]} />
          <meshStandardMaterial color="#dfd0b3" roughness={0.78} metalness={0.04} />
        </mesh>

        <Suspense fallback={null}>
          <ItemThumbnailBaker />
          <PreviewCharacterModel {...props} onReady={handleReady} />
        </Suspense>

        <OrbitControls
          enablePan={false}
          minDistance={1.8}
          maxDistance={6.5}
          maxPolarAngle={Math.PI * 0.49}
          target={[0, 0.92, 0]}
        />
      </Canvas>

      {!isLoaded && (
        <Flex
          position="absolute"
          inset={0}
          bg="#f5e9d3"
          direction="column"
          align="center"
          justify="center"
          gap={3}
          zIndex={5}
          data-testid="character-preview-loading"
        >
          <Spinner size="lg" color="#2f5d3a" />
          <Text fontSize="sm" fontWeight="600" color="#52402d">
            Loading character models…
          </Text>
        </Flex>
      )}
    </div>
  );
}
