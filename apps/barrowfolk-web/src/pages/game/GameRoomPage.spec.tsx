import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Room } from '@colyseus/sdk';
import { useEffect } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { MESSAGE_TYPES } from '@average.dev/barrowfolk-shared';
import {
  GameSessionProvider,
  useGameSession,
} from '../../context/GameSessionContext';
import { GameRoomPage } from './GameRoomPage';

vi.mock('../../components/arena/ArenaScene', () => ({
  ArenaScene: ({ players }: { players: Array<{ sessionId: string }> }) => (
    <div data-testid="arena-scene" data-player-count={players.length} />
  ),
}));

interface MockRoomBundle {
  room: Room;
  send: ReturnType<typeof vi.fn>;
  leave: ReturnType<typeof vi.fn>;
}

function createMockRoom(): MockRoomBundle {
  const send = vi.fn();
  const leave = vi.fn().mockResolvedValue(undefined);

  const players = new Map([
    [
      's-1',
      { sessionId: 's-1', name: 'Alden', isHost: true, health: 100, maxHealth: 100, isAlive: true },
    ],
    [
      's-2',
      { sessionId: 's-2', name: 'Rowan', isHost: false, health: 100, maxHealth: 100, isAlive: true },
    ],
  ]);

  const state = {
    lobbyName: 'Iron Barrow',
    phase: 'lobby' as const,
    hostSessionId: 's-1',
    maxPlayers: 8,
    arenaSize: 60,
    players,
    messages: [
      {
        id: 'sys-1',
        senderSessionId: 'system',
        senderName: 'System',
        text: 'Alden joined the lobby.',
        timestamp: 1700000000000,
      },
      {
        id: 'msg-1',
        senderSessionId: 's-2',
        senderName: 'Rowan',
        text: 'Ready when you are!',
        timestamp: 1700000005000,
      },
    ],
  };

  const onStateChange = Object.assign(
    (cb: (s: typeof state) => void) => {
      cb(state);
    },
    { remove: vi.fn() }
  );
  const onLeave = Object.assign(vi.fn(), { remove: vi.fn() });

  const room = {
    roomId: 'room-1',
    sessionId: 's-1',
    state,
    send,
    leave,
    onStateChange,
    onLeave,
  } as unknown as Room;

  return { room, send, leave };
}

function SeedRoom({ room }: { room: Room }) {
  const { dispatch } = useGameSession();
  useEffect(() => {
    dispatch({ type: 'ROOM_JOINED', payload: room });
  }, [dispatch, room]);
  return null;
}

describe('GameRoomPage', () => {
  it('renders 3D arena scene, HUD overlay, chat, controls, and leave flow', async () => {
    const { room, send, leave } = createMockRoom();

    render(
      <ChakraProvider value={defaultSystem}>
        <GameSessionProvider>
          <SeedRoom room={room} />
          <MemoryRouter initialEntries={['/game/room-1']}>
            <Routes>
              <Route path="/" element={<div>Back at Lobbies</div>} />
              <Route path="/game/:roomId" element={<GameRoomPage />} />
            </Routes>
          </MemoryRouter>
        </GameSessionProvider>
      </ChakraProvider>
    );

    const scene = await screen.findByTestId('arena-scene');
    expect(scene.getAttribute('data-player-count')).toBe('2');

    expect(screen.getByText('Iron Barrow')).toBeTruthy();
    expect(screen.getByText('2 / 8 Players')).toBeTruthy();
    expect(screen.getByText('Alden (Host)')).toBeTruthy();
    expect(screen.getAllByText('Rowan')).toHaveLength(2);
    expect(screen.getByText('Alden joined the lobby.')).toBeTruthy();
    expect(screen.getByText('Ready when you are!')).toBeTruthy();

    // Movement key outside chat input sends player_input
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.PLAYER_INPUT, {
      forward: true,
      backward: false,
      left: false,
      right: false,
      jump: false,
    });
    send.mockClear();

    // Typing inside chat input must NOT emit player_input
    const chatInput = screen.getByLabelText(/chat message/i);
    fireEvent.keyDown(chatInput, { code: 'KeyW' });
    fireEvent.keyDown(chatInput, { code: 'Space' });
    expect(send).not.toHaveBeenCalled();

    fireEvent.change(chatInput, { target: { value: 'Let us begin!' } });
    fireEvent.click(screen.getByRole('button', { name: /^send$/i }));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.CHAT, 'Let us begin!');

    fireEvent.click(screen.getByRole('button', { name: /start match/i }));
    expect(send).toHaveBeenCalledWith(MESSAGE_TYPES.START_MATCH);

    fireEvent.click(screen.getByRole('button', { name: /leave lobby/i }));
    await waitFor(() => {
      expect(leave).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Back at Lobbies')).toBeTruthy();
    });
  });
});
