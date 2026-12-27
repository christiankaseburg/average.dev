import type { Room } from '@colyseus/sdk';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { GameSessionProvider, useGameSession } from './GameSessionContext';

function createMockRoom(roomId: string): Room & { leave: ReturnType<typeof vi.fn> } {
  return {
    roomId,
    leave: vi.fn().mockResolvedValue(undefined),
  } as unknown as Room & { leave: ReturnType<typeof vi.fn> };
}

function wrapper({ children }: { children: ReactNode }) {
  return <GameSessionProvider>{children}</GameSessionProvider>;
}

describe('GameSessionContext', () => {
  it('returns the active room only when the roomId matches', () => {
    const room = createMockRoom('room-1');
    const { result } = renderHook(() => useGameSession(), { wrapper });

    act(() => {
      result.current.setActiveRoom(room);
    });

    expect(result.current.consumeRoomIfMatches('room-1')).toBe(room);
    expect(result.current.consumeRoomIfMatches('room-2')).toBeNull();
  });

  it('closes any previous room when replacing it with a different active room', () => {
    const room1 = createMockRoom('room-1');
    const room2 = createMockRoom('room-2');
    const { result } = renderHook(() => useGameSession(), { wrapper });

    act(() => {
      result.current.setActiveRoom(room1);
      result.current.setActiveRoom(room2);
    });

    expect(room1.leave).toHaveBeenCalledTimes(1);
    expect(room2.leave).not.toHaveBeenCalled();
    expect(result.current.activeRoom).toBe(room2);
  });

  it('disconnects immediately and clears activeRoom when leaveActiveRoom is called', async () => {
    const room = createMockRoom('room-1');
    const { result } = renderHook(() => useGameSession(), { wrapper });

    act(() => {
      result.current.setActiveRoom(room);
    });

    await act(async () => {
      await result.current.leaveActiveRoom();
    });

    expect(room.leave).toHaveBeenCalledTimes(1);
    expect(result.current.activeRoom).toBeNull();
  });
});
