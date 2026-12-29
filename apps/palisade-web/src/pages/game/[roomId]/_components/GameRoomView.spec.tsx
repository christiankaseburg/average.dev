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
  it('renders connected players, viewport slot, share link action, and leave button', () => {
    const onCopyShareLink = vi.fn();
    const onLeaveGame = vi.fn();
    const onChangeCameraMode = vi.fn();

    render(
      <ChakraProvider value={system}>
        <GameRoomView
          status="connected"
          roomId="abc-123"
          gameName="Iron Gate"
          shareUrl="http://192.168.1.10:4203/game/abc-123"
          players={[
            {
              sessionId: 's1',
              name: 'Alice',
              color: '#2F855A',
              x: 0,
              y: 0.5,
              z: 0,
              isLocal: true,
            },
            {
              sessionId: 's2',
              name: 'Bob',
              color: '#D69E2E',
              x: 3.5,
              y: 0.5,
              z: 0,
            },
          ]}
          error=""
          copied={false}
          cameraMode="three-quarter"
          cameraCapabilities={threeQuarterCapabilities}
          viewport={<div data-testid="palisade-canvas" />}
          onChangeCameraMode={onChangeCameraMode}
          onCopyShareLink={onCopyShareLink}
          onLeaveGame={onLeaveGame}
          onResetCamera={vi.fn()}
          onBackToLobby={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByText('Iron Gate')).toBeInTheDocument();
    expect(screen.getByText('2 online')).toBeInTheDocument();
    expect(screen.getByText('Alice (You)')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByTestId('palisade-canvas')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '3rd Person' }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy Link' }));
    fireEvent.click(screen.getByRole('button', { name: 'Leave' }));

    expect(onChangeCameraMode).toHaveBeenCalledWith('third-person');
    expect(onCopyShareLink).toHaveBeenCalledTimes(1);
    expect(onLeaveGame).toHaveBeenCalledTimes(1);
  });

  it('renders error state when room could not be joined', () => {
    const onBackToLobby = vi.fn();

    render(
      <ChakraProvider value={system}>
        <GameRoomView
          status="error"
          roomId="missing"
          gameName="Palisade"
          shareUrl=""
          players={[]}
          error="Room not found"
          copied={false}
          cameraMode="three-quarter"
          cameraCapabilities={threeQuarterCapabilities}
          onChangeCameraMode={vi.fn()}
          onCopyShareLink={vi.fn()}
          onLeaveGame={vi.fn()}
          onResetCamera={vi.fn()}
          onBackToLobby={onBackToLobby}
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
          status="connected"
          roomId="abc-123"
          gameName="Iron Gate"
          shareUrl="http://localhost:4203/game/abc-123"
          players={[]}
          placedCount={2}
          selectedStructureId="wall"
          error=""
          copied={false}
          cameraMode="three-quarter"
          cameraCapabilities={threeQuarterCapabilities}
          isBuildMode={true}
          onToggleBuildMode={onToggleBuildMode}
          onSelectStructure={onSelectStructure}
          onChangeCameraMode={vi.fn()}
          onCopyShareLink={vi.fn()}
          onLeaveGame={vi.fn()}
          onResetCamera={vi.fn()}
          onBackToLobby={vi.fn()}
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
          status="connected"
          roomId="abc-123"
          gameName="Iron Gate"
          shareUrl="http://localhost:4203/game/abc-123"
          players={[]}
          error=""
          buildNotice="Only the creator can remove this structure."
          copied={false}
          cameraMode="three-quarter"
          cameraCapabilities={threeQuarterCapabilities}
          onChangeCameraMode={vi.fn()}
          onCopyShareLink={vi.fn()}
          onLeaveGame={vi.fn()}
          onResetCamera={vi.fn()}
          onBackToLobby={vi.fn()}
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
          status="connected"
          roomId="abc-123"
          gameName="Iron Gate"
          shareUrl="http://localhost:4203/game/abc-123"
          players={[]}
          chatMessages={[
            { id: 'c1', kind: 'system', text: 'Alice joined the realm.', timestamp: 1 },
          ]}
          localPlayerName="Alice"
          error=""
          copied={false}
          cameraMode="three-quarter"
          cameraCapabilities={threeQuarterCapabilities}
          isChatOpen={true}
          onToggleChat={onToggleChat}
          onSendChatMessage={onSendChatMessage}
          onChangeCameraMode={vi.fn()}
          onCopyShareLink={vi.fn()}
          onLeaveGame={vi.fn()}
          onResetCamera={vi.fn()}
          onBackToLobby={vi.fn()}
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

  it('shows the pre-match loading gate and hides the viewport until assets finish loading', () => {
    render(
      <ChakraProvider value={system}>
        <GameRoomView
          status="connected"
          roomId="abc-123"
          gameName="Iron Gate"
          shareUrl="http://localhost:4203/game/abc-123"
          players={[]}
          error=""
          preload={{
            status: 'loading',
            loadedCount: 0,
            totalCount: 1,
            progressPercent: 45,
            currentAssetLabel: 'Settler',
            error: null,
          }}
          copied={false}
          cameraMode="three-quarter"
          cameraCapabilities={threeQuarterCapabilities}
          viewport={<div data-testid="palisade-canvas" />}
          onChangeCameraMode={vi.fn()}
          onCopyShareLink={vi.fn()}
          onLeaveGame={vi.fn()}
          onResetCamera={vi.fn()}
          onBackToLobby={vi.fn()}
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
          status="connected"
          roomId="abc-123"
          gameName="Iron Gate"
          shareUrl="http://localhost:4203/game/abc-123"
          players={[]}
          error=""
          preload={{
            status: 'error',
            loadedCount: 0,
            totalCount: 1,
            progressPercent: 0,
            currentAssetLabel: '',
            error: 'Network timeout',
          }}
          copied={false}
          cameraMode="three-quarter"
          cameraCapabilities={threeQuarterCapabilities}
          viewport={<div data-testid="palisade-canvas" />}
          onRetryPreload={onRetryPreload}
          onChangeCameraMode={vi.fn()}
          onCopyShareLink={vi.fn()}
          onLeaveGame={vi.fn()}
          onResetCamera={vi.fn()}
          onBackToLobby={onBackToLobby}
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
});
