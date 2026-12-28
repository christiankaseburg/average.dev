import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CameraModeCapabilities } from '../../../engine/camera/CameraMode';
import { system } from '../../../theme/system';
import { DevStudioView } from './DevStudioView';
import { STUDIO_TOOLS } from './useDevStudio';

const threeQuarterCapabilities: CameraModeCapabilities = {
  showCrosshair: false,
  usesPointerLock: false,
  getControlsHint: ({ prefix }) =>
    `${prefix ? `${prefix} · ` : ''}WASD move · Arrows camera · Scroll zoom · B build`,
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
          cameraMode="three-quarter"
          cameraCapabilities={threeQuarterCapabilities}
          isNavOpen={false}
          viewport={<div data-testid="palisade-canvas" />}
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
    expect(screen.getByTestId('palisade-canvas')).toBeInTheDocument();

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
          cameraMode="three-quarter"
          cameraCapabilities={threeQuarterCapabilities}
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

  it('passes extended playground catalog, delete, and clear actions to BuildPalette', () => {
    const onClearStructures = vi.fn();
    const onDeleteSelectedStructure = vi.fn();

    render(
      <ChakraProvider value={system}>
        <DevStudioView
          tools={STUDIO_TOOLS}
          activeTool="playground"
          placedCount={1}
          selectedStructureId={null}
          selectedPlacedStructureId="p1"
          cameraMode="three-quarter"
          cameraCapabilities={threeQuarterCapabilities}
          isBuildMode={true}
          canDeleteSelectedStructure={true}
          isNavOpen={false}
          onDeleteSelectedStructure={onDeleteSelectedStructure}
          onClearStructures={onClearStructures}
          onSelectTool={vi.fn()}
          onResetCamera={vi.fn()}
          onChangeCameraMode={vi.fn()}
          onOpenNav={vi.fn()}
          onCloseNav={vi.fn()}
          onBack={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByRole('button', { name: /Wood Wall/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Wood Tower/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Pillar\b/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Gatehouse/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Watchtower\b/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete selected structure' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onDeleteSelectedStructure).toHaveBeenCalledTimes(1);
    expect(onClearStructures).toHaveBeenCalledTimes(1);
  });

  it('renders custom toolContent instead of playground ViewportHud when active', () => {
    render(
      <ChakraProvider value={system}>
        <DevStudioView
          tools={STUDIO_TOOLS}
          activeTool="character-viewer"
          cameraMode="three-quarter"
          cameraCapabilities={threeQuarterCapabilities}
          isNavOpen={false}
          toolContent={<div data-testid="character-viewer-tool">Viewer</div>}
          onSelectTool={vi.fn()}
          onResetCamera={vi.fn()}
          onChangeCameraMode={vi.fn()}
          onOpenNav={vi.fn()}
          onCloseNav={vi.fn()}
          onBack={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByTestId('character-viewer-tool')).toBeInTheDocument();
    expect(screen.queryByRole('toolbar', { name: 'Build palette' })).not.toBeInTheDocument();
  });

  it('renders custom toolContent for structure-viewer activeTool', () => {
    render(
      <ChakraProvider value={system}>
        <DevStudioView
          tools={STUDIO_TOOLS}
          activeTool="structure-viewer"
          cameraMode="three-quarter"
          cameraCapabilities={threeQuarterCapabilities}
          isNavOpen={false}
          toolContent={<div data-testid="structure-viewer-tool">Structures</div>}
          onSelectTool={vi.fn()}
          onResetCamera={vi.fn()}
          onChangeCameraMode={vi.fn()}
          onOpenNav={vi.fn()}
          onCloseNav={vi.fn()}
          onBack={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByTestId('structure-viewer-tool')).toBeInTheDocument();
    expect(screen.queryByRole('toolbar', { name: 'Build palette' })).not.toBeInTheDocument();
  });
});
