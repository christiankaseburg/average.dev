import { Client, type Room } from '@colyseus/sdk';
import {
  PALISADE_ROOM_NAME,
  type CreateGameOptions,
  type GameSummary,
  type HealthResponse,
  type JoinGameOptions,
} from '@average.dev/palisade-shared';
import { appConfig } from '../config/env';

let clientInstance: Client | null = null;

export function getColyseusClient(): Client {
  if (!clientInstance) {
    clientInstance = new Client(appConfig.apiWsUrl);
  }
  return clientInstance;
}

export function resetColyseusClient(): void {
  clientInstance = null;
}

export async function fetchServerHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch(`${appConfig.apiHttpUrl}/api/health`, { signal });
  if (!response.ok) {
    throw new Error(`Health check failed (${response.status})`);
  }
  return (await response.json()) as HealthResponse;
}

export async function fetchActiveGames(signal?: AbortSignal): Promise<GameSummary[]> {
  const response = await fetch(`${appConfig.apiHttpUrl}/api/games`, { signal });
  if (!response.ok) {
    throw new Error(`Failed to fetch games (${response.status})`);
  }
  const data = (await response.json()) as { games?: GameSummary[] };
  return data.games ?? [];
}

export async function createPalisadeGame(options: CreateGameOptions = {}): Promise<Room> {
  return getColyseusClient().create(PALISADE_ROOM_NAME, options);
}

export async function joinPalisadeGameById(
  roomId: string,
  options: JoinGameOptions = {}
): Promise<Room> {
  return getColyseusClient().joinById(roomId, options);
}

/**
 * Extracts a roomId from either a raw room code ("abc123") or a full shared URL
 * ("http://192.168.1.10:4203/game/abc123").
 */
export function extractRoomIdFromInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }

  const gamePathMatch = trimmed.match(/\/game\/([^/?#]+)/i);
  if (gamePathMatch?.[1]) {
    return decodeURIComponent(gamePathMatch[1]);
  }

  return trimmed.replace(/\s+/g, '');
}
