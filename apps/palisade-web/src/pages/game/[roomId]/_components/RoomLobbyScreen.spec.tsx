import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PlayerBoxSnapshot } from '@average.dev/palisade-shared';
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
    selectedProjectileId: 'wood_arrow',
    pingMs: 28,
    connectionQuality: 'good',
    lastInputSeq: 0,
    joinOrder: 0,
    connected: true,
    ...overrides,
  };
}

describe('RoomLobbyScreen', () => {
  it('supports Ready with build selection, leader transfer, kick, and Start Game gate', () => {
    const onSetReady = vi.fn();
    const onStartGame = vi.fn();
    const onTransferLeader = vi.fn();
    const onKickPlayer = vi.fn();

    render(
      <ChakraProvider value={system}>
        <RoomLobbyScreen
          roomId="room-abc"
          gameName="Iron Hall"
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
          onSetReady={onSetReady}
          onStartGame={onStartGame}
          onTransferLeader={onTransferLeader}
          onKickPlayer={onKickPlayer}
          onLeaveLobby={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByText('Iron Hall')).toBeTruthy();
    expect(screen.getByLabelText('Connection Good (28 ms)')).toBeTruthy();
    expect(screen.getByLabelText('Connection Fair (145 ms)')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Make Leader/i }));
    expect(onTransferLeader).toHaveBeenCalledWith('p2');

    fireEvent.click(screen.getByRole('button', { name: /Kick/i }));
    expect(onKickPlayer).toHaveBeenCalledWith('p2');

    fireEvent.click(screen.getByRole('button', { name: /Start Game/i }));
    expect(onStartGame).toHaveBeenCalledTimes(1);
  });
});
