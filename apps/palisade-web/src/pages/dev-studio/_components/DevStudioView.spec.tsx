import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../../theme/system';
import { DevStudioView } from './DevStudioView';
import { STUDIO_TOOLS } from './useDevStudio';

vi.mock('../../../components/scene/PalisadeCanvas', () => ({
  PalisadeCanvas: ({ players }: { players: Array<{ sessionId: string }> }) => (
    <div data-testid="palisade-canvas" data-player-count={players.length} />
  ),
}));

const defaultPlayer = {
  sessionId: 'playground-0',
  name: 'Local Player',
  color: '#2F855A',
  x: 0,
  y: 0.5,
  z: 0,
  isLocal: true,
};

describe('DevStudioView', () => {
  it('renders side navigation with Playground as the first and active tool', () => {
    const onSelectTool = vi.fn();
    const onResetCamera = vi.fn();
    const onChangeCameraMode = vi.fn();
    const onOpenNav = vi.fn();
    const onCloseNav = vi.fn();
    const onBack = vi.fn();

    render(
      <ChakraProvider value={system}>
        <DevStudioView
          tools={STUDIO_TOOLS}
          activeTool="playground"
          players={[defaultPlayer]}
          resetCameraSeq={0}
          cameraMode="three-quarter"
          isNavOpen={false}
          onSelectTool={onSelectTool}
          onResetCamera={onResetCamera}
          onChangeCameraMode={onChangeCameraMode}
          onOpenNav={onOpenNav}
          onCloseNav={onCloseNav}
          onBack={onBack}
        />
      </ChakraProvider>
    );

    const nav = screen.getByRole('navigation', {
      name: 'Developer Studio tools',
      hidden: true,
    });
    const toolButtons = within(nav).getAllByRole('button', { hidden: true });
    expect(toolButtons[0]).toHaveTextContent('Playground');
    expect(toolButtons[0]).toHaveAttribute('aria-current', 'page');

    fireEvent.click(toolButtons[0]);
    expect(onSelectTool).toHaveBeenCalledWith('playground');

    expect(screen.queryByText('Client-side')).not.toBeInTheDocument();
    expect(screen.queryByText(STUDIO_TOOLS[0].description)).not.toBeInTheDocument();
    expect(screen.getByTestId('palisade-canvas')).toHaveAttribute('data-player-count', '1');
    expect(screen.queryByRole('button', { name: 'Add preview box' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove preview box' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '3rd Person' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset camera' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open tools navigation' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to Menu', hidden: true }));

    expect(onChangeCameraMode).toHaveBeenCalledWith('third-person');
    expect(onResetCamera).toHaveBeenCalledTimes(1);
    expect(onOpenNav).toHaveBeenCalledTimes(1);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('renders close button when mobile side navigation drawer is open', () => {
    const onCloseNav = vi.fn();

    render(
      <ChakraProvider value={system}>
        <DevStudioView
          tools={STUDIO_TOOLS}
          activeTool="playground"
          players={[defaultPlayer]}
          resetCameraSeq={0}
          cameraMode="three-quarter"
          isNavOpen={true}
          onSelectTool={vi.fn()}
          onResetCamera={vi.fn()}
          onChangeCameraMode={vi.fn()}
          onOpenNav={vi.fn()}
          onCloseNav={onCloseNav}
          onBack={vi.fn()}
        />
      </ChakraProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Close tools navigation' }));
    expect(onCloseNav).toHaveBeenCalledTimes(1);
  });

  it('passes extended playground catalog and clear action to BuildPalette', () => {
    const onClearStructures = vi.fn();

    render(
      <ChakraProvider value={system}>
        <DevStudioView
          tools={STUDIO_TOOLS}
          activeTool="playground"
          players={[defaultPlayer]}
          structures={[
            {
              id: 'p1',
              structureId: 'wall',
              x: 0.5,
              y: 0,
              z: 0.5,
              rotationY: 0,
              ownerSessionId: 'playground-0',
              createdAt: 1,
            },
          ]}
          isBuildMode={true}
          selectedStructureId="wall"
          onClearStructures={onClearStructures}
          resetCameraSeq={0}
          cameraMode="three-quarter"
          isNavOpen={false}
          onSelectTool={vi.fn()}
          onResetCamera={vi.fn()}
          onChangeCameraMode={vi.fn()}
          onOpenNav={vi.fn()}
          onCloseNav={vi.fn()}
          onBack={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByRole('button', { name: /Gatehouse/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Watchtower/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onClearStructures).toHaveBeenCalledTimes(1);
  });
});
