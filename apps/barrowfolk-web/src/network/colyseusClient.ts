import { Client, type Room } from '@colyseus/sdk';
import {
  ROOM_NAMES,
  type CreateLobbyOptions,
  type HealthResponse,
  type JoinLobbyOptions,
  type LobbySummary,
} from '@average.dev/barrowfolk-shared';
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
    throw new Error(`Health check failed with status ${response.status}`);
  }
  return (await response.json()) as HealthResponse;
}

export async function fetchLobbies(signal?: AbortSignal): Promise<LobbySummary[]> {
  const response = await fetch(`${appConfig.apiHttpUrl}/api/lobbies`, { signal });
  if (!response.ok) {
    throw new Error(`Failed to fetch lobbies (${response.status})`);
  }
  const data = (await response.json()) as { lobbies?: LobbySummary[] };
  return data.lobbies ?? [];
}

export async function createLobby(options: CreateLobbyOptions): Promise<Room> {
  return getColyseusClient().create(ROOM_NAMES.BATTLE_ROYALE, options);
}

export async function joinLobbyById(
  roomId: string,
  options: JoinLobbyOptions
): Promise<Room> {
  return getColyseusClient().joinById(roomId, options);
}
