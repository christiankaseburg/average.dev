import { Box } from '@chakra-ui/react';
import { useEffect, useRef } from 'react';
import { usePalisadeViewport } from '../../context/PalisadeViewportContext';
import { PalisadeEngine } from '../../engine/core/PalisadeEngine';
import type { MovementKeyState } from '../../engine/input/KeyboardMovementInput';
import { BuildPreviewLayer } from '../../engine/layers/BuildPreviewLayer';
import { CollisionDebugLayer } from '../../engine/layers/CollisionDebugLayer';
import {
  EnvironmentLayer,
  type EnvironmentLayerOptions,
} from '../../engine/layers/EnvironmentLayer';
import { MapLayer } from '../../engine/layers/MapLayer';
import { NpcTargetLayer } from '../../engine/layers/NpcTargetLayer';
import { OverheadHealthBarLayer } from '../../engine/layers/OverheadHealthBarLayer';
import { PlayerCharacterLayer } from '../../engine/layers/PlayerCharacterLayer';
import { ProjectileLayer } from '../../engine/layers/ProjectileLayer';
import { ShaderVfxLayer } from '../../engine/layers/ShaderVfxLayer';
import { StructureLayer } from '../../engine/layers/StructureLayer';

export interface PalisadeCanvasProps {
  ariaLabel?: string;
  environmentOptions?: EnvironmentLayerOptions;
  movementInputProvider?: () => MovementKeyState | null;
}

/**
 * Pure WebGL viewport mount host for PalisadeEngine.
 * Reads its controller from PalisadeViewportContext and performs zero state-sync useEffects.
 */
export function PalisadeCanvas({
  ariaLabel = 'Palisade 3D viewport',
  environmentOptions,
  movementInputProvider,
}: PalisadeCanvasProps) {
  const controller = usePalisadeViewport();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef(controller);
  const environmentOptionsRef = useRef(environmentOptions);
  const movementInputProviderRef = useRef(movementInputProvider);
  controllerRef.current = controller;
  environmentOptionsRef.current = environmentOptions;
  movementInputProviderRef.current = movementInputProvider;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const activeController = controllerRef.current;
    const playerLayer = new PlayerCharacterLayer();
    const npcLayer = new NpcTargetLayer();
    const engine = new PalisadeEngine({
      container,
      layers: [
        new EnvironmentLayer(environmentOptionsRef.current),
        new MapLayer(),
        playerLayer,
        npcLayer,
        new StructureLayer(),
        new ProjectileLayer(),
        new ShaderVfxLayer(),
        new OverheadHealthBarLayer({
          getPlayerVisualPosition: (sessionId) =>
            playerLayer.getVisualPosition(sessionId),
          getNpcVisualPosition: (npcId) => npcLayer.getVisualPosition(npcId),
        }),
        new BuildPreviewLayer(),
        new CollisionDebugLayer(),
      ],
      initialState: activeController.getInitialEngineState(),
      cameraMode: activeController.getInitialCameraMode(),
      localSimulationMode: activeController.getInitialSimulationMode(),
      movementInputProvider: () => movementInputProviderRef.current?.() ?? null,
    });

    activeController.attachEngine(engine);
    engine.start();

    return () => {
      activeController.attachEngine(null);
      engine.dispose();
    };
  }, []);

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
