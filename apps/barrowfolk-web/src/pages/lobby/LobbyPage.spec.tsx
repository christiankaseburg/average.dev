import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Room } from '@colyseus/sdk';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LobbySummary } from '@average.dev/barrowfolk-shared';
import { GameSessionProvider } from '../../context/GameSessionContext';
import * as colyseusClient from '../../network/colyseusClient';
import { LobbyPage } from './LobbyPage';

const sampleLobbies: LobbySummary[] = [
  {
    roomId: 'room-abc123',
    lobbyName: 'Ash Moor',
    phase: 'lobby',
    hostName: 'Rowan',
    playerCount: 2,
    maxPlayers: 8,
    createdAt: 2000,
  },
  {
    roomId: 'room-started',
    lobbyName: 'Old Cairn',
    phase: 'playing',
    hostName: 'Bram',
    playerCount: 4,
    maxPlayers: 4,
    createdAt: 1000,
  },
];

function renderLobbyPage() {
  return render(
    <ChakraProvider value={defaultSystem}>
      <GameSessionProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={<LobbyPage />} />
            <Route path="/customize" element={<div>Entered Customization</div>} />
            <Route path="/game/:roomId" element={<div>Entered Game Room</div>} />
          </Routes>
        </MemoryRouter>
      </GameSessionProvider>
    </ChakraProvider>
  );
}

describe('LobbyPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders active lobbies fetched from the API', async () => {
    vi.spyOn(colyseusClient, 'fetchLobbies').mockResolvedValue(sampleLobbies);

    renderLobbyPage();

    expect(await screen.findByText('Ash Moor')).toBeTruthy();
    expect(screen.getByText('2 / 8')).toBeTruthy();
    expect(screen.getByText('Old Cairn')).toBeTruthy();
    expect(screen.getByText('Full')).toBeTruthy();
  });

  it('creates a lobby and navigates into the game room when hosting', async () => {
    vi.spyOn(colyseusClient, 'fetchLobbies').mockResolvedValue([]);
    const createSpy = vi
      .spyOn(colyseusClient, 'createLobby')
      .mockResolvedValue({ roomId: 'new-room-1', leave: vi.fn() } as unknown as Room);

    renderLobbyPage();

    const nameInput = screen.getByLabelText(/fighter name/i);
    const lobbyInput = screen.getByLabelText(/lobby name/i);

    fireEvent.change(nameInput, { target: { value: 'Alden' } });
    fireEvent.change(lobbyInput, { target: { value: 'Iron Barrow' } });
    fireEvent.click(screen.getByRole('button', { name: /host lobby/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({
        lobbyName: 'Iron Barrow',
        playerName: 'Alden',
        maxPlayers: 16,
      });
      expect(screen.getByText('Entered Game Room')).toBeTruthy();
    });
  });

  it('joins an open lobby by roomId and navigates into the game room', async () => {
    vi.spyOn(colyseusClient, 'fetchLobbies').mockResolvedValue(sampleLobbies);
    const joinSpy = vi
      .spyOn(colyseusClient, 'joinLobbyById')
      .mockResolvedValue({ roomId: 'room-abc123', leave: vi.fn() } as unknown as Room);

    renderLobbyPage();

    expect(await screen.findByText('Ash Moor')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/fighter name/i), {
      target: { value: 'Mira' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^join$/i }));

    await waitFor(() => {
      expect(joinSpy).toHaveBeenCalledWith('room-abc123', { playerName: 'Mira' });
      expect(screen.getByText('Entered Game Room')).toBeTruthy();
    });
  });

  it('navigates to the customization screen from the main screen button', async () => {
    vi.spyOn(colyseusClient, 'fetchLobbies').mockResolvedValue([]);

    renderLobbyPage();

    fireEvent.click(screen.getByRole('button', { name: /customization/i }));

    await waitFor(() => {
      expect(screen.getByText('Entered Customization')).toBeTruthy();
    });
  });
});
