import { Box } from '@chakra-ui/react';
import { useEffect, useRef } from 'react';
import type { StructureSnapshot } from '@average.dev/palisade-shared';
import type { CameraModeId } from '../../engine/camera/CameraMode';
import {
  PalisadeEngine,
  type LocalSimulationMode,
} from '../../engine/core/PalisadeEngine';
import type {
  BuildPreviewState,
  RenderPlayerBox,
} from '../../engine/core/SceneLayer';
import type { MovementKeyState } from '../../engine/input/KeyboardMovementInput';
import { BuildPreviewLayer } from '../../engine/layers/BuildPreviewLayer';
import {
  EnvironmentLayer,
  type EnvironmentLayerOptions,
} from '../../engine/layers/EnvironmentLayer';
import { PlayerBoxLayer } from '../../engine/layers/PlayerBoxLayer';
import { StructureLayer } from '../../engine/layers/StructureLayer';
import { UvEditorMapLayer } from '../../engine/layers/UvEditorMapLayer';

export interface PalisadeCanvasProps {
  players: RenderPlayerBox[];
  structures?: StructureSnapshot[];
  buildPreview?: BuildPreviewState | null;
  resetCameraSeq?: number;
  ariaLabel?: string;
  environmentOptions?: EnvironmentLayerOptions;
  cameraMode?: CameraModeId;
  localSimulationMode?: LocalSimulationMode;
  movementInputProvider?: () => MovementKeyState | null;
  onEngineReady?: (engine: PalisadeEngine | null) => void;
  onPointerLockChange?: (locked: boolean) => void;
}

/**
 * Thin React bridge around the pure Three.js PalisadeEngine.
 * Mounts the shared layered scene (Environment -> UvEditorMap -> PlayerBoxes -> Structures -> BuildPreview)
 * and forwards state updates without recreating the WebGL context.
 */
export function PalisadeCanvas({
  players,
  structures,
  buildPreview,
  resetCameraSeq = 0,
  ariaLabel = 'Palisade 3D viewport',
  environmentOptions,
  cameraMode = 'three-quarter',
  localSimulationMode = 'none',
  movementInputProvider,
  onEngineReady,
  onPointerLockChange,
}: PalisadeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PalisadeEngine | null>(null);
  const movementInputProviderRef = useRef(movementInputProvider);
  const onEngineReadyRef = useRef(onEngineReady);
  const onPointerLockChangeRef = useRef(onPointerLockChange);
  movementInputProviderRef.current = movementInputProvider;
  onEngineReadyRef.current = onEngineReady;
  onPointerLockChangeRef.current = onPointerLockChange;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const engine = new PalisadeEngine({
      container,
      layers: [
        new EnvironmentLayer(environmentOptions),
        new UvEditorMapLayer(),
        new PlayerBoxLayer(),
        new StructureLayer(),
        new BuildPreviewLayer(),
      ],
      initialState: {
        players,
        ...(structures !== undefined ? { structures } : {}),
        ...(buildPreview !== undefined ? { buildPreview } : {}),
      },
      cameraMode,
      localSimulationMode,
      movementInputProvider: () => movementInputProviderRef.current?.() ?? null,
      onPointerLockChange: (locked) => onPointerLockChangeRef.current?.(locked),
    });
    engineRef.current = engine;
    onEngineReadyRef.current?.(engine);
    engine.start();

    return () => {
      onEngineReadyRef.current?.(null);
      engine.dispose();
      engineRef.current = null;
    };
    // Players and camera mode updates are synced via the effects below so WebGL is never torn down.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setWorldState({ players });
  }, [players]);

  useEffect(() => {
    if (structures !== undefined) {
      engineRef.current?.setStructures(structures);
    }
  }, [structures]);

  useEffect(() => {
    if (buildPreview !== undefined) {
      engineRef.current?.setBuildPreview(buildPreview);
    }
  }, [buildPreview]);

  useEffect(() => {
    engineRef.current?.setCameraMode(cameraMode);
  }, [cameraMode]);

  useEffect(() => {
    engineRef.current?.setLocalSimulationMode(localSimulationMode);
  }, [localSimulationMode]);

  useEffect(() => {
    if (resetCameraSeq > 0) {
      engineRef.current?.resetCamera();
    }
  }, [resetCameraSeq]);

  return (
    <Box
      ref={containerRef}
      role="img"
      aria-label={ariaLabel}
      w="100%"
      h="100%"
      position="relative"
      overflow="hidden"
      bg={environmentOptions?.backgroundColor ?? '#18191b'}
      css={{ touchAction: 'none' }}
    />
  );
}
