import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CHARACTER_ASSETS } from '@average.dev/palisade-shared';
import { system } from '../../../../theme/system';
import { ModelViewerPanel } from './ModelViewerPanel';

describe('ModelViewerPanel', () => {
  it('renders available clips, Start/Stop/Loop controls, and custom extension slot', () => {
    const onSelectClip = vi.fn();
    const onPlay = vi.fn();
    const onStop = vi.fn();
    const onToggleLoop = vi.fn();
    const onResetCamera = vi.fn();

    render(
      <ChakraProvider value={system}>
        <ModelViewerPanel
          title="Character Viewer"
          description="Inspect low-poly character animations."
          assets={CHARACTER_ASSETS}
          selectedAssetKey="character_base"
          status="ready"
          availableClips={[
            { name: 'Idle', duration: 2.0 },
            { name: 'Move', duration: 0.8 },
            { name: 'Attack', duration: 0.8 },
          ]}
          selectedClip="Idle"
          viewport={<div data-testid="preview-canvas" />}
          extraControlsSlot={<div data-testid="extra-controls">Custom action</div>}
          isPlaying={true}
          isLooping={true}
          onSelectAsset={vi.fn()}
          onSelectClip={onSelectClip}
          onPlay={onPlay}
          onStop={onStop}
          onToggleLoop={onToggleLoop}
          onResetCamera={onResetCamera}
          onRetry={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByTestId('preview-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('extra-controls')).toBeInTheDocument();
    expect(screen.getByText('Idle · Playing (Loop)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Move/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    fireEvent.click(screen.getByRole('button', { name: /Loop: On/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset camera' }));

    expect(onSelectClip).toHaveBeenCalledWith('Move');
    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(onToggleLoop).toHaveBeenCalledTimes(1);
    expect(onResetCamera).toHaveBeenCalledTimes(1);
  });

  it('renders error overlay with Retry button', () => {
    const onRetry = vi.fn();
    render(
      <ChakraProvider value={system}>
        <ModelViewerPanel
          title="Character Viewer"
          description="Inspect low-poly character animations."
          assets={CHARACTER_ASSETS}
          selectedAssetKey="character_base"
          status="error"
          error="Model failed to load"
          availableClips={[]}
          selectedClip={null}
          isPlaying={false}
          isLooping={true}
          onSelectAsset={vi.fn()}
          onSelectClip={vi.fn()}
          onPlay={vi.fn()}
          onStop={vi.fn()}
          onToggleLoop={vi.fn()}
          onResetCamera={vi.fn()}
          onRetry={onRetry}
        />
      </ChakraProvider>
    );

    expect(screen.getByText('Model failed to load')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('hides animation controls when hideAnimationsWhenEmpty is true and no clips exist, and shows them when clips exist', () => {
    const assets = [
      ...CHARACTER_ASSETS,
      {
        ...CHARACTER_ASSETS[0],
        key: 'structure_wall',
        category: 'structure' as const,
        label: 'Wall',
      },
    ];

    const { rerender } = render(
      <ChakraProvider value={system}>
        <ModelViewerPanel
          title="Structure Viewer"
          description="Inspect structures."
          assets={assets}
          selectedAssetKey="structure_wall"
          status="ready"
          availableClips={[]}
          selectedClip={null}
          assetSectionLabel="Structure"
          statusBadgeText="Procedural · 1×1"
          viewportCaption="Drag to orbit · Scroll to zoom"
          hideAnimationsWhenEmpty={true}
          isPlaying={false}
          isLooping={true}
          onSelectAsset={vi.fn()}
          onSelectClip={vi.fn()}
          onPlay={vi.fn()}
          onStop={vi.fn()}
          onToggleLoop={vi.fn()}
          onResetCamera={vi.fn()}
          onRetry={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByText('Structure')).toBeInTheDocument();
    expect(screen.getByText('Procedural · 1×1')).toBeInTheDocument();
    expect(screen.getByText('Drag to orbit · Scroll to zoom')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Loop:/i })).not.toBeInTheDocument();

    rerender(
      <ChakraProvider value={system}>
        <ModelViewerPanel
          title="Structure Viewer"
          description="Inspect structures."
          assets={assets}
          selectedAssetKey="structure_wall"
          status="ready"
          availableClips={[{ name: 'Open', duration: 1.2 }]}
          selectedClip="Open"
          assetSectionLabel="Structure"
          statusBadgeText="GLB Model · 1×1"
          viewportCaption="Drag to orbit · Scroll to zoom"
          hideAnimationsWhenEmpty={true}
          isPlaying={true}
          isLooping={true}
          onSelectAsset={vi.fn()}
          onSelectClip={vi.fn()}
          onPlay={vi.fn()}
          onStop={vi.fn()}
          onToggleLoop={vi.fn()}
          onResetCamera={vi.fn()}
          onRetry={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Loop: On/i })).toBeInTheDocument();
  });

  it('renders Model Metadata tiles for GLB and procedural models', () => {
    const { rerender } = render(
      <ChakraProvider value={system}>
        <ModelViewerPanel
          title="Structure Viewer"
          description="Inspect structures."
          assets={CHARACTER_ASSETS}
          selectedAssetKey="character_base"
          status="ready"
          availableClips={[]}
          selectedClip={null}
          modelMetadata={{
            triangles: 4000,
            vertices: 6123,
            dimensions: { width: 2.934, height: 5.498, depth: 3.612 },
            fileBytes: 335140,
          }}
          isPlaying={false}
          isLooping={true}
          onSelectAsset={vi.fn()}
          onSelectClip={vi.fn()}
          onPlay={vi.fn()}
          onStop={vi.fn()}
          onToggleLoop={vi.fn()}
          onResetCamera={vi.fn()}
          onRetry={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByText('Model Metadata')).toBeInTheDocument();
    expect(screen.getByText('4,000')).toBeInTheDocument();
    expect(screen.getByText('6,123')).toBeInTheDocument();
    expect(screen.getByText('2.93 × 5.50 × 3.61 m')).toBeInTheDocument();
    expect(screen.getByText('335.1 KB')).toBeInTheDocument();

    rerender(
      <ChakraProvider value={system}>
        <ModelViewerPanel
          title="Structure Viewer"
          description="Inspect structures."
          assets={CHARACTER_ASSETS}
          selectedAssetKey="character_base"
          status="ready"
          availableClips={[]}
          selectedClip={null}
          modelMetadata={{
            triangles: 24,
            vertices: 48,
            dimensions: { width: 1.0, height: 1.5, depth: 0.46 },
            fileBytes: null,
          }}
          isPlaying={false}
          isLooping={true}
          onSelectAsset={vi.fn()}
          onSelectClip={vi.fn()}
          onPlay={vi.fn()}
          onStop={vi.fn()}
          onToggleLoop={vi.fn()}
          onResetCamera={vi.fn()}
          onRetry={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByText('Procedural')).toBeInTheDocument();
  });
});
