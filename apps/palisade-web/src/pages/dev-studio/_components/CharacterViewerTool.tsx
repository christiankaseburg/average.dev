import { Box } from '@chakra-ui/react';
import { useEffect, useRef } from 'react';
import {
  CHARACTER_ASSETS,
  DEFAULT_CHARACTER_ASSET_KEY,
} from '@average.dev/palisade-shared';
import { ModelPreviewEngine } from '../../../engine/preview/ModelPreviewEngine';
import { ModelViewerPanel } from './model-viewer/ModelViewerPanel';
import { useModelViewer } from './model-viewer/useModelViewer';

/**
 * Character Viewer tool powered by the shared extensible ModelViewerPanel and
 * useModelViewer foundation. Connects only to CHARACTER_ASSETS and exposes
 * available clips alongside Start, Stop, and Loop controls.
 */
export function CharacterViewerTool() {
  const viewer = useModelViewer({
    assets: CHARACTER_ASSETS,
    initialAssetKey: DEFAULT_CHARACTER_ASSET_KEY,
    autoPlayClip: 'Idle',
  });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const attachEngineRef = useRef(viewer.attachEngine);
  attachEngineRef.current = viewer.attachEngine;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const engine = new ModelPreviewEngine({ container });
    attachEngineRef.current(engine);
    engine.start();

    return () => {
      attachEngineRef.current(null);
      engine.dispose();
    };
  }, []);

  return (
    <ModelViewerPanel
      title="Character Viewer"
      description="Inspect low-poly character models and test available animations."
      assets={viewer.assets}
      selectedAssetKey={viewer.selectedAssetKey}
      status={viewer.status}
      error={viewer.error}
      availableClips={viewer.availableClips}
      selectedClip={viewer.selectedClip}
      viewport={
        <Box
          ref={containerRef}
          role="img"
          aria-label="Character model 3D preview"
          w="100%"
          h="100%"
          css={{ touchAction: 'none' }}
        />
      }
      isPlaying={viewer.isPlaying}
      isLooping={viewer.isLooping}
      onSelectAsset={viewer.selectAsset}
      onSelectClip={viewer.selectClip}
      onPlay={viewer.play}
      onStop={viewer.stop}
      onToggleLoop={viewer.toggleLoop}
      onResetCamera={viewer.resetCamera}
      onRetry={viewer.retry}
    />
  );
}
