export type MatchPhase = 'lobby' | 'playing' | 'ended';

export type WeaponType = 'unarmed' | 'sword' | 'bow';

export type PlayerAction =
  | 'idle'
  | 'run'
  | 'punch'
  | 'sword'
  | 'bow_draw'
  | 'bow_release'
  | 'death';

export type EquipmentSlot =
  | 'hood'
  | 'shirt'
  | 'pants'
  | 'shoes'
  | 'belt'
  | 'shoulderArmor'
  | 'armArmor'
  | 'armGuard'
  | 'kneeGuard'
  | 'shinCloth';

export type EquipmentLoadout = Record<EquipmentSlot, boolean>;

export const DEFAULT_EQUIPMENT_LOADOUT: Readonly<EquipmentLoadout> = {
  hood: false,
  shirt: true,
  pants: true,
  shoes: true,
  belt: true,
  shoulderArmor: false,
  armArmor: false,
  armGuard: false,
  kneeGuard: false,
  shinCloth: false,
};

export interface LobbyMetadata {
  lobbyName: string;
  phase: MatchPhase;
  hostName: string;
  maxPlayers: number;
  createdAt: number;
}

export interface LobbySummary {
  roomId: string;
  lobbyName: string;
  phase: MatchPhase;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  createdAt: number;
}

export interface CreateLobbyOptions {
  lobbyName: string;
  playerName: string;
  maxPlayers?: number;
}

export interface JoinLobbyOptions {
  playerName: string;
}

export interface PlayerInputPayload {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  jump: boolean;
}

export interface ChatMessagePayload {
  id: string;
  senderSessionId: string;
  senderName: string;
  text: string;
  timestamp: number;
}

export interface PlayerSnapshot {
  sessionId: string;
  name: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  health: number;
  maxHealth: number;
  isAlive: boolean;
  weapon: WeaponType;
  action: PlayerAction;
  isHost: boolean;
}

export interface HealthResponse {
  status: 'ok';
  server: 'barrowfolk-api';
  database: string;
  uptimeSeconds: number;
  timestamp: string;
}

export interface MatchRecord {
  id: string;
  roomId: string;
  lobbyName: string;
  winnerSessionId: string;
  winnerName: string;
  playerCount: number;
  startedAt: string;
  endedAt: string;
}
