import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../../../theme/system';
import { GameRoomView } from './GameRoomView';

vi.mock('../../../../components/scene/PalisadeCanvas', () => ({
  PalisadeCanvas: ({ players }: { players: Array<{ sessionId: string }> }) => (
    <div data-testid="palisade-canvas" data-player-count={players.length} />
  ),
}));

describe('GameRoomView', () => {
  it('renders connected players, share link action, and leave button', () => {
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
          resetCameraSeq={0}
          cameraMode="three-quarter"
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
    expect(screen.getByTestId('palisade-canvas')).toHaveAttribute('data-player-count', '2');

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
          resetCameraSeq={0}
          cameraMode="three-quarter"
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
          isBuildMode={true}
          selectedStructureId="wall"
          onToggleBuildMode={onToggleBuildMode}
          onSelectStructure={onSelectStructure}
          error=""
          copied={false}
          resetCameraSeq={0}
          cameraMode="three-quarter"
          onChangeCameraMode={vi.fn()}
          onCopyShareLink={vi.fn()}
          onLeaveGame={vi.fn()}
          onResetCamera={vi.fn()}
          onBackToLobby={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByRole('toolbar', { name: 'Build palette' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Wall/i })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: /Pillar/i }));
    expect(onSelectStructure).toHaveBeenCalledWith('pillar');
    expect(screen.queryByRole('button', { name: /Watchtower/i })).not.toBeInTheDocument();
  });
});
