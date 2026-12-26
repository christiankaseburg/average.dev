import { Box } from '@chakra-ui/react';
import { useEffect, useRef } from 'react';
import { PalisadeEngine } from '../../engine/core/PalisadeEngine';
import type { RenderPlayerBox } from '../../engine/core/SceneLayer';
import {
  EnvironmentLayer,
  type EnvironmentLayerOptions,
} from '../../engine/layers/EnvironmentLayer';
import { PlayerBoxLayer } from '../../engine/layers/PlayerBoxLayer';
import { UvEditorMapLayer } from '../../engine/layers/UvEditorMapLayer';

export interface PalisadeCanvasProps {
  players: RenderPlayerBox[];
  resetCameraSeq?: number;
  ariaLabel?: string;
  environmentOptions?: EnvironmentLayerOptions;
}

/**
 * Thin React bridge around the pure Three.js PalisadeEngine.
 * Mounts the shared layered scene (Environment -> UvEditorMap -> PlayerBoxes)
 * and forwards state updates without recreating the WebGL context.
 */
export function PalisadeCanvas({
  players,
  resetCameraSeq = 0,
  ariaLabel = 'Palisade 3D viewport',
  environmentOptions,
}: PalisadeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PalisadeEngine | null>(null);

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
      ],
      initialState: { players },
    });
    engineRef.current = engine;
    engine.start();

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Players updates are synced via the effect below so WebGL is never torn down.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setWorldState({ players });
  }, [players]);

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
