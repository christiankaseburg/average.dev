import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CORE_STRUCTURES } from '@average.dev/palisade-shared';
import type { CameraModeCapabilities } from '../../engine/camera/CameraMode';
import { system } from '../../theme/system';
import { ViewportHud } from './ViewportHud';

const capabilitiesWithCrosshair: CameraModeCapabilities = {
  showCrosshair: true,
  usesPointerLock: true,
  getControlsHint: ({ isPointerLocked, prefix }) =>
    `${prefix ?? 'Game'} · ${isPointerLocked ? 'Locked' : 'Unlocked'}`,
};

const capabilitiesNoCrosshair: CameraModeCapabilities = {
  showCrosshair: false,
  usesPointerLock: false,
  getControlsHint: () => 'WASD move · Arrows camera',
};

describe('ViewportHud', () => {
  it('renders capability-driven hint, camera actions, and BuildPalette in Studio toolbar mode', () => {
    const onChangeCameraMode = vi.fn();
    const onResetCamera = vi.fn();
    const onToggleBuildMode = vi.fn();

    render(
      <ChakraProvider value={system}>
        <ViewportHud
          cameraMode="three-quarter"
          cameraCapabilities={capabilitiesNoCrosshair}
          buildCatalog={CORE_STRUCTURES}
          placedCount={2}
          buildRotationDeg={0}
          selectedBlueprintId={null}
          selectedPlacedStructureId={null}
          topLeftSlot={<div>Top Left</div>}
          topRightExtraSlot={<button type="button">Extra</button>}
          bottomExtraSlot={<div>Bottom Slot</div>}
          isPointerLocked={false}
          isBuildMode={false}
          showDevToolbar={true}
          onChangeCameraMode={onChangeCameraMode}
          onResetCamera={onResetCamera}
          onToggleBuildMode={onToggleBuildMode}
          onSelectBlueprint={vi.fn()}
          onRotateBuild={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByText('Top Left')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Extra' })).toBeInTheDocument();
    expect(screen.getByText('Bottom Slot')).toBeInTheDocument();
    expect(screen.getByText('WASD move · Arrows camera')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '3rd Person' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset camera' }));
    fireEvent.click(screen.getByRole('button', { name: 'Build [B]' }));

    expect(onChangeCameraMode).toHaveBeenCalledWith('third-person');
    expect(onResetCamera).toHaveBeenCalledTimes(1);
    expect(onToggleBuildMode).toHaveBeenCalledTimes(1);
  });

  it('renders clean game HUD layout without dev toolbar when showDevToolbar is false', () => {
    const onOpenPauseMenu = vi.fn();
    const onResetCamera = vi.fn();
    const onToggleBuildMode = vi.fn();

    render(
      <ChakraProvider value={system}>
        <ViewportHud
          cameraMode="three-quarter"
          cameraCapabilities={capabilitiesNoCrosshair}
          buildCatalog={CORE_STRUCTURES}
          placedCount={0}
          buildRotationDeg={0}
          selectedBlueprintId={null}
          selectedPlacedStructureId={null}
          healthBarSlot={<div>Health Crest</div>}
          weaponBarSlot={<div>Weapon Tray</div>}
          debugPingMs={24}
          connectionQuality="good"
          showDevToolbar={false}
          isPointerLocked={false}
          isBuildMode={false}
          onOpenPauseMenu={onOpenPauseMenu}
          onChangeCameraMode={vi.fn()}
          onResetCamera={onResetCamera}
          onToggleBuildMode={onToggleBuildMode}
          onSelectBlueprint={vi.fn()}
          onRotateBuild={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByText('Health Crest')).toBeInTheDocument();
    expect(screen.getByText('Weapon Tray')).toBeInTheDocument();
    expect(screen.getByText('24 ms')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '3rd Person' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Build [B]' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Press [B] to open Build Interface'));
    expect(onToggleBuildMode).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Open game menu' }));
    expect(onOpenPauseMenu).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Reset camera' }));
    expect(onResetCamera).toHaveBeenCalledTimes(1);
  });

  it('shows crosshair and prefixed locked hint when cameraCapabilities.showCrosshair is true', () => {
    const { container } = render(
      <ChakraProvider value={system}>
        <ViewportHud
          cameraMode="third-person"
          cameraCapabilities={capabilitiesWithCrosshair}
          buildCatalog={CORE_STRUCTURES}
          placedCount={0}
          buildRotationDeg={0}
          selectedBlueprintId={null}
          selectedPlacedStructureId={null}
          controlsHintPrefix="Playground"
          isPointerLocked={true}
          isBuildMode={false}
          showDevToolbar={true}
          onChangeCameraMode={vi.fn()}
          onResetCamera={vi.fn()}
          onToggleBuildMode={vi.fn()}
          onSelectBlueprint={vi.fn()}
          onRotateBuild={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByText('Playground · Locked')).toBeInTheDocument();
    expect(container.querySelector('[aria-hidden="true"]')).toBeInTheDocument();
  });
});
