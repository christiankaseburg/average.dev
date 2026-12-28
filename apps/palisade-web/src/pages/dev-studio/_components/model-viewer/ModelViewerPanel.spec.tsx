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
          selectedAssetKey="character_settler"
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
          selectedAssetKey="character_settler"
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
});
