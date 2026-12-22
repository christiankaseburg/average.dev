import { Client, type Room } from '@colyseus/sdk';
import {
  ROOM_NAME,
  type CreatePartyOptions,
  type HealthResponse,
  type JoinPartyOptions,
  type LobbySummary,
} from '@average.dev/christmas-party-shared';
import { appConfig } from '../config/env';

let clientInstance: Client | null = null;

export function getColyseusClient(): Client {
  if (!clientInstance) {
    clientInstance = new Client(appConfig.apiWsUrl);
  }
  return clientInstance;
}

export async function fetchServerHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch(`${appConfig.apiHttpUrl}/api/health`, { signal });
  if (!response.ok) throw new Error(`Health check failed (${response.status})`);
  return (await response.json()) as HealthResponse;
}

export async function fetchLobbies(signal?: AbortSignal): Promise<LobbySummary[]> {
  const response = await fetch(`${appConfig.apiHttpUrl}/api/lobbies`, { signal });
  if (!response.ok) throw new Error(`Failed to fetch lobbies (${response.status})`);
  const data = (await response.json()) as { lobbies?: LobbySummary[] };
  return data.lobbies ?? [];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type PartyRoom = Room<any, any>;

export async function hostParty(options: CreatePartyOptions): Promise<PartyRoom> {
  return getColyseusClient().create(ROOM_NAME, options);
}

export async function joinPartyById(roomId: string, options: JoinPartyOptions): Promise<PartyRoom> {
  return getColyseusClient().joinById(roomId, options);
}

const RECONNECT_KEY = 'christmas-party:reconnect';

export interface StoredReconnect {
  roomId: string;
  token: string;
  savedAt: number;
}

export function saveReconnect(roomId: string, token: string): void {
  try {
    const value: StoredReconnect = { roomId, token, savedAt: Date.now() };
    sessionStorage.setItem(RECONNECT_KEY, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}

export function loadReconnect(roomId: string): StoredReconnect | null {
  try {
    const raw = sessionStorage.getItem(RECONNECT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredReconnect;
    if (parsed.roomId !== roomId) return null;
    if (Date.now() - parsed.savedAt > 60_000) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearReconnect(): void {
  try {
    sessionStorage.removeItem(RECONNECT_KEY);
  } catch {
    /* ignore */
  }
}

export async function reconnectParty(token: string): Promise<PartyRoom> {
  return getColyseusClient().reconnect(token);
}
