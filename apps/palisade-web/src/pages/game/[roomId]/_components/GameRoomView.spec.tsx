import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CameraModeCapabilities } from '../../../../engine/camera/CameraMode';
import { system } from '../../../../theme/system';
import { GameRoomView } from './GameRoomView';

const threeQuarterCapabilities: CameraModeCapabilities = {
  showCrosshair: false,
  usesPointerLock: false,
  getControlsHint: () => 'WASD move · Arrows camera · Scroll zoom · B build',
};

describe('GameRoomView', () => {
  it('renders clean gameplay HUD without room clutter and opens pause menu from minimap rim button', () => {
    const onOpenPauseMenu = vi.fn();
    const onResetCamera = vi.fn();

    render(
      <ChakraProvider value={system}>
        <GameRoomView
          cameraCapabilities={threeQuarterCapabilities}
          cameraMode="three-quarter"
          debugPingMs={24}
          error=""
          gameName="Iron Gate"
          roomId="abc-123"
          status="connected"
          viewport={<div data-testid="palisade-canvas" />}
          onBackToLobby={vi.fn()}
          onChangeCameraMode={vi.fn()}
          onOpenPauseMenu={onOpenPauseMenu}
          onResetCamera={onResetCamera}
        />
      </ChakraProvider>
    );

    expect(screen.getByTestId('palisade-canvas')).toBeInTheDocument();
    expect(screen.getByText(/Press \[B\] to open Build Interface/i)).toBeInTheDocument();
    expect(screen.getByText('24 ms')).toBeInTheDocument();

    // Cluttered top-HUD room info, share link, leave button, and roster pill are removed from active play
    expect(screen.queryByRole('button', { name: 'Copy Link' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Leave' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '3rd Person' })).not.toBeInTheDocument();
    expect(screen.queryByText('Alice (You)')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open game menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset camera' }));

    expect(onOpenPauseMenu).toHaveBeenCalledTimes(1);
    expect(onResetCamera).toHaveBeenCalledTimes(1);
  });

  it('renders error state when room could not be joined', () => {
    const onBackToLobby = vi.fn();

    render(
      <ChakraProvider value={system}>
        <GameRoomView
          cameraCapabilities={threeQuarterCapabilities}
          cameraMode="three-quarter"
          error="Room not found"
          gameName="Palisade"
          roomId="missing"
          status="error"
          onBackToLobby={onBackToLobby}
          onChangeCameraMode={vi.fn()}
          onResetCamera={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByText('Room not found')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to Game Lobby' }));
    expect(onBackToLobby).toHaveBeenCalledTimes(1);
  });

  it('renders the reusable build palette with core structures in build mode', () => {
    const onToggleBuildMode = vi.fn();
    const onSelectStructure = vi.fn();

    render(
      <ChakraProvider value={system}>
        <GameRoomView
          cameraCapabilities={threeQuarterCapabilities}
          cameraMode="three-quarter"
          error=""
          gameName="Iron Gate"
          isBuildMode={true}
          placedCount={2}
          roomId="abc-123"
          selectedStructureId="wall"
          status="connected"
          onBackToLobby={vi.fn()}
          onChangeCameraMode={vi.fn()}
          onResetCamera={vi.fn()}
          onSelectStructure={onSelectStructure}
          onToggleBuildMode={onToggleBuildMode}
        />
      </ChakraProvider>
    );

    expect(screen.getByRole('toolbar', { name: 'Build palette' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Wall\b/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Wood Wall/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Wood Gate/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Wood Tower/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Medieval Keep/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Wood Tower/i }));
    expect(onSelectStructure).toHaveBeenCalledWith('wood_tower');
    expect(screen.queryByRole('button', { name: /^Pillar\b/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Gatehouse/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Watchtower\b/i })).not.toBeInTheDocument();
  });

  it('renders a non-blocking status notice when buildNotice is set', () => {
    render(
      <ChakraProvider value={system}>
        <GameRoomView
          buildNotice="Only the creator can remove this structure."
          cameraCapabilities={threeQuarterCapabilities}
          cameraMode="three-quarter"
          error=""
          gameName="Iron Gate"
          roomId="abc-123"
          status="connected"
          onBackToLobby={vi.fn()}
          onChangeCameraMode={vi.fn()}
          onResetCamera={vi.fn()}
        />
      </ChakraProvider>
    );

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Only the creator can remove this structure.');
  });

  it('renders the collapsible chat box and forwards send and toggle callbacks', () => {
    const onToggleChat = vi.fn();
    const onSendChatMessage = vi.fn();

    render(
      <ChakraProvider value={system}>
        <GameRoomView
          cameraCapabilities={threeQuarterCapabilities}
          cameraMode="three-quarter"
          chatMessages={[
            { id: 'c1', kind: 'system', text: 'Alice joined the realm.', timestamp: 1 },
          ]}
          error=""
          gameName="Iron Gate"
          isChatOpen={true}
          localPlayerName="Alice"
          roomId="abc-123"
          status="connected"
          onBackToLobby={vi.fn()}
          onChangeCameraMode={vi.fn()}
          onResetCamera={vi.fn()}
          onSendChatMessage={onSendChatMessage}
          onToggleChat={onToggleChat}
        />
      </ChakraProvider>
    );

    expect(screen.getByText('Alice joined the realm.')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Chat message' }), {
      target: { value: 'Hello!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(onSendChatMessage).toHaveBeenCalledWith('Hello!');

    fireEvent.click(screen.getByRole('button', { name: 'Hide chat' }));
    expect(onToggleChat).toHaveBeenCalledTimes(1);
  });

  it('shows the touch build prompt on touch layouts', () => {
    render(
      <ChakraProvider value={system}>
        <GameRoomView
          cameraCapabilities={threeQuarterCapabilities}
          cameraMode="three-quarter"
          error=""
          gameName="Iron Gate"
          isTouchLayout={true}
          roomId="abc-123"
          status="connected"
          onBackToLobby={vi.fn()}
          onChangeCameraMode={vi.fn()}
          onResetCamera={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByText(/Tap \[Build\] to open Build Interface/i)).toBeInTheDocument();
  });

  it('shows the pre-match loading gate and hides the viewport until assets finish loading', () => {
    render(
      <ChakraProvider value={system}>
        <GameRoomView
          cameraCapabilities={threeQuarterCapabilities}
          cameraMode="three-quarter"
          error=""
          gameName="Iron Gate"
          preload={{
            status: 'loading',
            loadedCount: 0,
            totalCount: 1,
            progressPercent: 45,
            currentAssetLabel: 'Settler',
            error: null,
          }}
          roomId="abc-123"
          status="connected"
          viewport={<div data-testid="palisade-canvas" />}
          onBackToLobby={vi.fn()}
          onChangeCameraMode={vi.fn()}
          onResetCamera={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.queryByTestId('palisade-canvas')).not.toBeInTheDocument();
    expect(screen.getByText(/Loading Settler \(0\/1\)/i)).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '45');
  });

  it('renders asset error state with retry and back to lobby actions', () => {
    const onRetryPreload = vi.fn();
    const onBackToLobby = vi.fn();

    render(
      <ChakraProvider value={system}>
        <GameRoomView
          cameraCapabilities={threeQuarterCapabilities}
          cameraMode="three-quarter"
          error=""
          gameName="Iron Gate"
          preload={{
            status: 'error',
            loadedCount: 0,
            totalCount: 1,
            progressPercent: 0,
            currentAssetLabel: '',
            error: 'Network timeout',
          }}
          roomId="abc-123"
          status="connected"
          viewport={<div data-testid="palisade-canvas" />}
          onBackToLobby={onBackToLobby}
          onChangeCameraMode={vi.fn()}
          onResetCamera={vi.fn()}
          onRetryPreload={onRetryPreload}
        />
      </ChakraProvider>
    );

    expect(screen.queryByTestId('palisade-canvas')).not.toBeInTheDocument();
    expect(screen.getByText('Network timeout')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry Asset Load' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to Game Lobby' }));
    expect(onRetryPreload).toHaveBeenCalledTimes(1);
    expect(onBackToLobby).toHaveBeenCalledTimes(1);
  });

  it('hides the build prompt and BuildPalette when allowBuilding is false', () => {
    render(
      <ChakraProvider value={system}>
        <GameRoomView
          allowBuilding={false}
          cameraCapabilities={threeQuarterCapabilities}
          cameraMode="three-quarter"
          error=""
          gameName="Duel Arena"
          isBuildMode={true}
          roomId="duel-1"
          status="connected"
          onBackToLobby={vi.fn()}
          onChangeCameraMode={vi.fn()}
          onResetCamera={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(
      screen.queryByText(/Press \[B\] to open Build Interface/i)
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('toolbar', { name: 'Build palette' })
    ).not.toBeInTheDocument();
  });
});