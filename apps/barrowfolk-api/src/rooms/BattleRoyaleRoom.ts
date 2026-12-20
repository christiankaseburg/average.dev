import { Client, Room } from 'colyseus';
import {
  GAME_CONSTANTS,
  MESSAGE_TYPES,
  type LobbyMetadata,
  type PlayerInputPayload,
} from '@average.dev/barrowfolk-shared';
import {
  EMPTY_PLAYER_INPUT,
  computeSpawnPosition,
  sanitizePlayerInput,
  stepPlayerMovement,
} from '../systems/movementSystem';
import {
  BattleRoyaleState,
  ChatMessageState,
  EquipmentState,
  PlayerState,
} from './schema/BattleRoyaleState';

export interface BattleRoyaleRoomOptions {
  lobbyName?: string;
  maxPlayers?: number;
  playerName?: string;
}

const MAX_LOBBY_NAME_LENGTH = 40;
const MAX_PLAYER_NAME_LENGTH = 24;
const MAX_CHAT_MESSAGE_LENGTH = 280;
const MAX_CHAT_HISTORY = 100;

function sanitizeText(raw: unknown, maxLength: number, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().slice(0, maxLength);
  return trimmed || fallback;
}

function extractChatText(payload: unknown): string {
  if (typeof payload === 'string') {
    return payload.trim().slice(0, MAX_CHAT_MESSAGE_LENGTH);
  }
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'text' in payload &&
    typeof (payload as { text?: unknown }).text === 'string'
  ) {
    return (payload as { text: string }).text.trim().slice(0, MAX_CHAT_MESSAGE_LENGTH);
  }
  return '';
}

export class BattleRoyaleRoom extends Room<{
  state: BattleRoyaleState;
  metadata: LobbyMetadata;
}> {
  private createdAt = Date.now();
  private readonly playerInputs = new Map<string, PlayerInputPayload>();
  private spawnIndex = 0;

  onCreate(options: BattleRoyaleRoomOptions = {}): void {
    const lobbyName = sanitizeText(
      options.lobbyName,
      MAX_LOBBY_NAME_LENGTH,
      'Barrowfolk Arena'
    );
    const maxPlayers = Math.max(
      GAME_CONSTANTS.MIN_PLAYERS_TO_START,
      Math.min(options.maxPlayers ?? GAME_CONSTANTS.MAX_PLAYERS_DEFAULT, 64)
    );

    this.maxClients = maxPlayers;
    this.createdAt = Date.now();

    const state = new BattleRoyaleState();
    state.lobbyName = lobbyName;
    state.phase = 'lobby';
    state.maxPlayers = maxPlayers;
    state.arenaSize = GAME_CONSTANTS.ARENA_SIZE;
    this.setState(state);

    void this.syncMetadata();

    this.onMessage(MESSAGE_TYPES.CHAT, (client, payload: unknown) => {
      this.handleChatMessage(client, payload);
    });

    this.onMessage(MESSAGE_TYPES.START_MATCH, (client) => {
      this.handleStartMatch(client);
    });

    this.onMessage(MESSAGE_TYPES.PLAYER_INPUT, (client, payload: unknown) => {
      this.playerInputs.set(client.sessionId, sanitizePlayerInput(payload));
    });

    this.setSimulationInterval(
      (deltaTimeMs) => {
        this.stepSimulation(deltaTimeMs);
      },
      1000 / GAME_CONSTANTS.TICK_RATE_HZ
    );
  }

  onJoin(client: Client, options: BattleRoyaleRoomOptions = {}): void {
    const player = new PlayerState();
    player.sessionId = client.sessionId;
    player.name = sanitizeText(
      options.playerName,
      MAX_PLAYER_NAME_LENGTH,
      `Player-${client.sessionId.slice(0, 4)}`
    );
    player.health = GAME_CONSTANTS.DEFAULT_MAX_HEALTH;
    player.maxHealth = GAME_CONSTANTS.DEFAULT_MAX_HEALTH;
    player.isAlive = true;
    player.weapon = 'unarmed';
    player.action = 'idle';

    const spawn = computeSpawnPosition(this.spawnIndex, this.state.arenaSize);
    this.spawnIndex += 1;
    player.x = spawn.x;
    player.y = spawn.y;
    player.z = spawn.z;
    player.vy = 0;
    player.rotationY = spawn.rotationY;

    const equipment = new EquipmentState();
    equipment.applyDefaults();
    player.equipment = equipment;

    const isFirstPlayer = !this.state.hostSessionId;
    if (isFirstPlayer) {
      this.state.hostSessionId = client.sessionId;
      player.isHost = true;
    }

    this.playerInputs.set(client.sessionId, { ...EMPTY_PLAYER_INPUT });
    this.state.players.set(client.sessionId, player);
    this.pushSystemMessage(`${player.name} joined the lobby.`);
    void this.syncMetadata();
  }

  onLeave(client: Client): void {
    const leavingPlayer = this.state.players.get(client.sessionId);
    const leavingName = leavingPlayer?.name ?? `Player-${client.sessionId.slice(0, 4)}`;
    const wasHost = this.state.hostSessionId === client.sessionId;

    this.playerInputs.delete(client.sessionId);
    this.state.players.delete(client.sessionId);
    this.pushSystemMessage(`${leavingName} left the lobby.`);

    if (wasHost) {
      const nextHost = this.state.players.values().next().value;
      if (nextHost) {
        this.state.hostSessionId = nextHost.sessionId;
        nextHost.isHost = true;
        this.pushSystemMessage(`${nextHost.name} is now the host.`);
      } else {
        this.state.hostSessionId = '';
      }
    }

    void this.syncMetadata();
  }

  private stepSimulation(deltaTimeMs: number): void {
    const dtSeconds = Math.min(Math.max(deltaTimeMs / 1000, 0), 0.1);
    this.state.players.forEach((player, sessionId) => {
      const input = this.playerInputs.get(sessionId) ?? EMPTY_PLAYER_INPUT;
      stepPlayerMovement(player, input, dtSeconds, this.state.arenaSize);
    });
  }

  private handleStartMatch(client: Client): void {
    if (client.sessionId !== this.state.hostSessionId) return;
    if (this.state.phase !== 'lobby') return;

    const host = this.state.players.get(client.sessionId);
    this.state.phase = 'playing';
    this.pushSystemMessage(`Match started by ${host?.name ?? 'the host'}.`);
    void this.lock();
    void this.syncMetadata();
  }

  private handleChatMessage(client: Client, payload: unknown): void {
    const text = extractChatText(payload);
    if (!text) return;

    const sender = this.state.players.get(client.sessionId);
    this.appendChatMessage(client.sessionId, sender?.name ?? 'Unknown', text);
  }

  private pushSystemMessage(text: string): void {
    this.appendChatMessage('system', 'System', text);
  }

  private appendChatMessage(
    senderSessionId: string,
    senderName: string,
    text: string
  ): void {
    const msg = new ChatMessageState();
    msg.id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    msg.senderSessionId = senderSessionId;
    msg.senderName = senderName;
    msg.text = text;
    msg.timestamp = Date.now();
    this.state.messages.push(msg);

    if (this.state.messages.length > MAX_CHAT_HISTORY) {
      this.state.messages.shift();
    }
  }

  private async syncMetadata(): Promise<void> {
    const host = this.state.hostSessionId
      ? this.state.players.get(this.state.hostSessionId)
      : undefined;

    await this.setMetadata({
      lobbyName: this.state.lobbyName,
      phase: this.state.phase,
      hostName: host?.name ?? 'Open',
      maxPlayers: this.state.maxPlayers,
      createdAt: this.createdAt,
    });
  }
}
