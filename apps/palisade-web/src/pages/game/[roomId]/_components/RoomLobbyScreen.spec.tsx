import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  createStarterBuilds,
  type PlayerBoxSnapshot,
} from '@average.dev/palisade-shared';
import { ThemeProvider } from '../../../../context/ThemeContext';
import { system } from '../../../../theme/system';
import { RoomLobbyScreen } from './RoomLobbyScreen';

function makePlayer(overrides: Partial<PlayerBoxSnapshot> = {}): PlayerBoxSnapshot {
  return {
    sessionId: 'p1',
    name: 'Alice',
    color: '#2F855A',
    x: 0,
    y: 0.5,
    z: 0,
    rotationY: 0,
    vx: 0,
    vz: 0,
    action: 'idle',
    weaponStyle: 'unarmed',
    hp: 100,
    maxHp: 100,
    alive: true,
    buildType: 'regular',
    ready: false,
    hasChosenBuild: false,
    weaponId: 'weapon_unarmed',
    pingMs: 28,
    connectionQuality: 'good',
    lastInputSeq: 0,
    joinOrder: 0,
    connected: true,
    ...overrides,
  };
}

describe('RoomLobbyScreen', () => {
  it('supports Ready with class select, live Map/Mode settings, leader transfer, kick, disband, and Start Game', async () => {
    const onSetReady = vi.fn();
    const onUpdateSettings = vi.fn();
    const onStartGame = vi.fn();
    const onTransferLeader = vi.fn();
    const onKickPlayer = vi.fn();
    const onDisbandLobby = vi.fn();

    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <RoomLobbyScreen
            roomId="room-abc"
            gameName="Iron Hall"
            mapId="greek_wilderness"
            gameMode="survivor"
            maxPlayers={8}
            players={[
              makePlayer({ sessionId: 'p1', name: 'Alice', ready: true }),
              makePlayer({
                sessionId: 'p2',
                name: 'Bob',
                buildType: 'mage',
                ready: true,
                pingMs: 145,
                connectionQuality: 'fair',
              }),
            ]}
            localSessionId="p1"
            hostSessionId="p1"
            savedBuilds={createStarterBuilds(100)}
            defaultBuildId="starter-warrior"
            onSetReady={onSetReady}
            onUpdateSettings={onUpdateSettings}
            onStartGame={onStartGame}
            onTransferLeader={onTransferLeader}
            onKickPlayer={onKickPlayer}
            onDisbandLobby={onDisbandLobby}
            onLeaveLobby={vi.fn()}
          />
        </ThemeProvider>
      </ChakraProvider>
    );

    expect(screen.getByText('Iron Hall')).toBeTruthy();
    expect(screen.getByLabelText('Connection Good (28 ms)')).toBeTruthy();
    expect(screen.getByLabelText('Connection Fair (145 ms)')).toBeTruthy();

    fireEvent.change(screen.getByRole('combobox', { name: 'Choose build' }), {
      target: { value: 'starter-mage' },
    });
    expect(onSetReady).toHaveBeenCalledWith(
      'mage',
      true,
      expect.objectContaining({
        name: 'Arcane Pyromancer',
        classType: 'mage',
      })
    );

    fireEvent.click(screen.getByRole('button', { name: /UV Playground/i }));
    expect(onUpdateSettings).toHaveBeenCalledWith({
      mapId: 'uv_playground',
      gameMode: 'sandbox',
    });

    fireEvent.click(screen.getByRole('button', { name: /Sandbox/i }));
    expect(onUpdateSettings).toHaveBeenCalledWith({ gameMode: 'sandbox' });

    const promoteBtn = screen.getByRole('button', { name: /Make Leader/i });
    fireEvent.mouseEnter(promoteBtn.parentElement as HTMLElement);
    expect(await screen.findByText('Promote to Party Leader')).toBeInTheDocument();
    fireEvent.click(promoteBtn);
    expect(onTransferLeader).toHaveBeenCalledWith('p2');
    await waitFor(() => {
      expect(screen.queryByText('Promote to Party Leader')).not.toBeInTheDocument();
    });

    const kickBtn = screen.getByRole('button', { name: /Kick/i });
    fireEvent.mouseEnter(kickBtn.parentElement as HTMLElement);
    expect(await screen.findByText('Kick Player')).toBeInTheDocument();
    fireEvent.click(kickBtn);
    expect(onKickPlayer).toHaveBeenCalledWith('p2');
    await waitFor(() => {
      expect(screen.queryByText('Kick Player')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Disband Party/i }));
    expect(onDisbandLobby).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Start Game/i }));
    expect(onStartGame).toHaveBeenCalledTimes(1);
  });

  it('shows themed info box on hover/click when Start Game is disabled', async () => {
    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <RoomLobbyScreen
            roomId="room-abc"
            gameName="Iron Hall"
            mapId="greek_wilderness"
            gameMode="survivor"
            players={[makePlayer({ sessionId: 'p1', name: 'Alice', ready: false })]}
            localSessionId="p1"
            hostSessionId="p1"
            onSetReady={vi.fn()}
            onStartGame={vi.fn()}
            onTransferLeader={vi.fn()}
            onKickPlayer={vi.fn()}
            onLeaveLobby={vi.fn()}
          />
        </ThemeProvider>
      </ChakraProvider>
    );

    const startBtn = screen.getByRole('button', { name: /Start Game/i });
    expect(startBtn).toBeDisabled();
    fireEvent.click(startBtn.parentElement as HTMLElement);
    expect(
      await screen.findByText('Waiting for every player to Ready Up.')
    ).toBeInTheDocument();
  });
});
