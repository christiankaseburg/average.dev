import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HealthResponse, LobbySummary } from '@average.dev/barrowfolk-shared';
import { resolveWebAppConfig } from '../config/env';
import {
  createLobby,
  fetchLobbies,
  fetchServerHealth,
  joinLobbyById,
  resetColyseusClient,
} from './colyseusClient';

const mockCreate = vi.fn();
const mockJoinById = vi.fn();

vi.mock('@colyseus/sdk', () => ({
  Client: vi.fn().mockImplementation(function () {
    return {
      create: mockCreate,
      joinById: mockJoinById,
    };
  }),
}));

describe('colyseusClient', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    mockCreate.mockReset();
    mockJoinById.mockReset();
    resetColyseusClient();
  });

  it('fetches server health payload when response is ok', async () => {
    const mockHealth: HealthResponse = {
      status: 'ok',
      server: 'barrowfolk-api',
      database: 'sqlite',
      uptimeSeconds: 12,
      timestamp: '2026-12-19T19:00:00.000Z',
    };

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockHealth,
      })
    );

    const result = await fetchServerHealth();
    expect(result).toEqual(mockHealth);
  });

  it('throws when server health endpoint returns non-OK status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
      })
    );

    await expect(fetchServerHealth()).rejects.toThrow('status 503');
  });

  it('fetches and unwraps lobbies list', async () => {
    const mockLobbies: LobbySummary[] = [
      {
        roomId: 'room-1',
        lobbyName: 'Barrow Keep',
        gameType: 'battle_royale',
        phase: 'lobby',
        hostName: 'Alden',
        playerCount: 1,
        maxPlayers: 16,
        createdAt: 1000,
      },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ lobbies: mockLobbies }),
      })
    );

    const lobbies = await fetchLobbies();
    expect(lobbies).toEqual(mockLobbies);
  });

  it('creates a battle_royale lobby via Colyseus Client', async () => {
    const fakeRoom = { roomId: 'room-42' };
    mockCreate.mockResolvedValue(fakeRoom);

    const room = await createLobby({
      lobbyName: 'Iron Barrow',
      playerName: 'Alden',
      maxPlayers: 8,
    });

    expect(mockCreate).toHaveBeenCalledWith('battle_royale', {
      lobbyName: 'Iron Barrow',
      playerName: 'Alden',
      maxPlayers: 8,
    });
    expect(room).toBe(fakeRoom);
  });

  it('joins a lobby by ID via Colyseus Client', async () => {
    const fakeRoom = { roomId: 'room-42' };
    mockJoinById.mockResolvedValue(fakeRoom);

    const room = await joinLobbyById('room-42', { playerName: 'Rowan' });

    expect(mockJoinById).toHaveBeenCalledWith('room-42', { playerName: 'Rowan' });
    expect(room).toBe(fakeRoom);
  });

  it('auto-derives API URLs from browser hostname for localhost, LAN phone IPs, and overrides', () => {
    expect(resolveWebAppConfig({}, { hostname: 'localhost', protocol: 'http:' })).toEqual({
      apiHttpUrl: 'http://localhost:2568',
      apiWsUrl: 'ws://localhost:2568',
    });

    expect(resolveWebAppConfig({}, { hostname: '192.168.1.42', protocol: 'http:' })).toEqual({
      apiHttpUrl: 'http://192.168.1.42:2568',
      apiWsUrl: 'ws://192.168.1.42:2568',
    });

    expect(
      resolveWebAppConfig(
        { VITE_API_PORT: '3000' },
        { hostname: 'barrowfolk.local', protocol: 'https:' }
      )
    ).toEqual({
      apiHttpUrl: 'https://barrowfolk.local:3000',
      apiWsUrl: 'wss://barrowfolk.local:3000',
    });

    expect(
      resolveWebAppConfig(
        {
          VITE_API_HTTP_URL: 'https://api.example.com',
          VITE_API_WS_URL: 'wss://api.example.com',
        },
        { hostname: '192.168.1.42', protocol: 'http:' }
      )
    ).toEqual({
      apiHttpUrl: 'https://api.example.com',
      apiWsUrl: 'wss://api.example.com',
    });
  });
});
