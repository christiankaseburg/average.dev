import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../../theme/system';
import { GameLobbyView } from './GameLobbyView';

describe('GameLobbyView', () => {
  it('renders create, join, and active games list interactions', () => {
    const onCreateGame = vi.fn();
    const onJoinRoom = vi.fn();
    const onRefreshGames = vi.fn();

    render(
      <ChakraProvider value={system}>
        <GameLobbyView
          playerName="Alden"
          gameName="North Keep"
          joinInput="room-99"
          games={[
            {
              roomId: 'room-1',
              gameName: 'Oak Wall',
              hostName: 'Alden',
              playerCount: 1,
              maxPlayers: 8,
              createdAt: 1,
            },
          ]}
          serverStatus="online"
          isLoadingGames={false}
          isCreating={false}
          error=""
          onPlayerNameChange={vi.fn()}
          onGameNameChange={vi.fn()}
          onJoinInputChange={vi.fn()}
          onCreateGame={onCreateGame}
          onJoinSubmit={(e) => e.preventDefault()}
          onJoinRoom={onJoinRoom}
          onRefreshGames={onRefreshGames}
        />
      </ChakraProvider>
    );

    expect(screen.getByText('Server Online')).toBeInTheDocument();
    expect(screen.getByText('Oak Wall')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Create Game' }));
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(onCreateGame).toHaveBeenCalledTimes(1);
    expect(onJoinRoom).toHaveBeenCalledWith('room-1');
    expect(onRefreshGames).toHaveBeenCalledTimes(1);
  });
});
