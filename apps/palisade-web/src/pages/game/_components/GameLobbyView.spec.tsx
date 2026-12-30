import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../../../context/ThemeContext';
import { system } from '../../../theme/system';
import { GameLobbyView } from './GameLobbyView';

describe('GameLobbyView', () => {
  it('renders Find Games lobbies, filters, Friends TODO label, and join/create/refresh interactions', () => {
    const onCreateGame = vi.fn();
    const onJoinRoom = vi.fn();
    const onRefreshGames = vi.fn();
    const onOpenJoinCode = vi.fn();
    const onBackToMenu = vi.fn();

    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <GameLobbyView
            playerName="Alden"
            joinInput="room-99"
            games={[
              {
                roomId: 'room-1',
                gameName: 'Oak Wall',
                hostName: 'Alden',
                playerCount: 1,
                maxPlayers: 8,
                phase: 'lobby',
                mapId: 'greek_wilderness',
                gameMode: 'survivor',
                createdAt: 1,
              },
            ]}
            isLoadingGames={false}
            isCreating={false}
            error=""
            onBackToMenu={onBackToMenu}
            onOpenJoinCode={onOpenJoinCode}
            onPlayerNameChange={vi.fn()}
            onJoinInputChange={vi.fn()}
            onCreateGame={onCreateGame}
            onJoinSubmit={(e) => e.preventDefault()}
            onJoinRoom={onJoinRoom}
            onRefreshGames={onRefreshGames}
          />
        </ThemeProvider>
      </ChakraProvider>
    );

    expect(screen.queryByText('Server Online')).not.toBeInTheDocument();
    expect(screen.getByText('Oak Wall')).toBeInTheDocument();
    expect(
      screen.getByText('TO DO: connect to backend data source')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Create Game' }));
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    fireEvent.click(screen.getByRole('button', { name: 'Join With Code' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to Menu' }));

    expect(onCreateGame).toHaveBeenCalledTimes(1);
    expect(onJoinRoom).toHaveBeenCalledWith('room-1');
    expect(onRefreshGames).toHaveBeenCalledTimes(1);
    expect(onOpenJoinCode).toHaveBeenCalledTimes(1);
    expect(onBackToMenu).toHaveBeenCalledTimes(1);
  });

  it('shows placeholder notice when Friends tab is selected', () => {
    render(
      <ChakraProvider value={system}>
        <GameLobbyView
          playerName="Alden"
          joinInput=""
          games={[]}
          activeTab="friends"
          isLoadingGames={false}
          isCreating={false}
          error=""
          onPlayerNameChange={vi.fn()}
          onJoinInputChange={vi.fn()}
          onCreateGame={vi.fn()}
          onJoinSubmit={(e) => e.preventDefault()}
          onJoinRoom={vi.fn()}
          onRefreshGames={vi.fn()}
        />
      </ChakraProvider>
    );

    expect(screen.getByText('Friends Lobbies Unavailable')).toBeInTheDocument();
  });

  it('keeps the Join With Code dialog scrollable when content overflows', () => {
    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <GameLobbyView
            playerName="Alden"
            joinInput=""
            games={[]}
            isJoinCodeOpen={true}
            isLoadingGames={false}
            isCreating={false}
            error=""
            onPlayerNameChange={vi.fn()}
            onJoinInputChange={vi.fn()}
            onCreateGame={vi.fn()}
            onJoinSubmit={(e) => e.preventDefault()}
            onJoinRoom={vi.fn()}
            onRefreshGames={vi.fn()}
          />
        </ThemeProvider>
      </ChakraProvider>
    );

    const dialog = screen.getByRole('dialog', { name: 'Join with room code' });
    expect(dialog).toHaveStyle({
      overflowY: 'auto',
      overscrollBehavior: 'contain',
      alignItems: 'flex-start',
    });
  });
});
