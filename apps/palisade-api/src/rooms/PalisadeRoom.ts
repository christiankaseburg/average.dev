import { Room, type Client } from 'colyseus';
import {
  DEFAULT_GAME_NAME,
  DEFAULT_PLAYER_NAME,
  EMPTY_PLAYER_INPUT,
  MAX_GAME_NAME_LENGTH,
  MAX_PLAYERS,
  PALISADE_MESSAGES,
  SIM_RATE_HZ,
  assignPlayerColor,
  computePlayerSpawnPosition,
  sanitizeDisplayName,
  sanitizePlayerInput,
  stepPlayerMovement,
  type CreateGameOptions,
  type GameMetadata,
  type JoinGameOptions,
  type PlayerInputPayload,
} from '@average.dev/palisade-shared';
import { PalisadeState, PlayerSchema } from './schema/PalisadeState';

export class PalisadeRoom extends Room<{
  state: PalisadeState;
  metadata: GameMetadata;
}> {
  maxClients = MAX_PLAYERS;
  autoDispose = true;

  private nextJoinOrder = 0;
  private metadataKey = '';
  private createdAt = Date.now();
  private readonly playerInputs = new Map<string, PlayerInputPayload>();

  onCreate(options: Partial<CreateGameOptions> = {}): void {
    this.createdAt = Date.now();
    this.nextJoinOrder = 0;
    this.playerInputs.clear();

    const state = new PalisadeState();
    state.gameName = sanitizeDisplayName(
      options.gameName,
      DEFAULT_GAME_NAME,
      MAX_GAME_NAME_LENGTH
    );
    state.createdAt = this.createdAt;
    this.setState(state);

    this.onMessage(PALISADE_MESSAGES.PLAYER_INPUT, (client, payload: unknown) => {
      if (!this.state.players.has(client.sessionId)) {
        return;
      }
      this.playerInputs.set(client.sessionId, sanitizePlayerInput(payload));
    });

    this.setSimulationInterval((deltaMs: number) => {
      this.stepSimulation(deltaMs);
    }, 1000 / SIM_RATE_HZ);

    this.setPatchRate(1000 / SIM_RATE_HZ);
    void this.refreshMetadata();
  }

  onJoin(client: Client, options: Partial<JoinGameOptions> = {}): void {
    const joinOrder = this.nextJoinOrder;
    this.nextJoinOrder += 1;

    const spawn = computePlayerSpawnPosition(joinOrder);
    const player = new PlayerSchema();
    player.sessionId = client.sessionId;
    player.name = sanitizeDisplayName(options.playerName, `${DEFAULT_PLAYER_NAME} ${joinOrder + 1}`);
    player.color = assignPlayerColor(joinOrder);
    player.x = spawn.x;
    player.y = spawn.y;
    player.z = spawn.z;
    player.rotationY = 0;
    player.vx = 0;
    player.vz = 0;
    player.action = 'idle';
    player.lastInputSeq = 0;
    player.joinOrder = joinOrder;
    player.connected = true;

    this.state.players.set(client.sessionId, player);
    this.playerInputs.set(client.sessionId, { ...EMPTY_PLAYER_INPUT });
    if (!this.state.hostSessionId) {
      this.state.hostSessionId = client.sessionId;
    }

    void this.refreshMetadata();
  }

  async onLeave(client: Client): Promise<void> {
    this.state.players.delete(client.sessionId);
    this.playerInputs.delete(client.sessionId);

    if (this.state.hostSessionId === client.sessionId) {
      const nextHost = this.state.players.values().next().value;
      this.state.hostSessionId = nextHost?.sessionId ?? '';
    }

    await this.refreshMetadata();

    if (this.state.players.size === 0) {
      await this.disconnect();
    }
  }

  onDispose(): void {
    this.playerInputs.clear();
    this.state.players.clear();
  }

  private stepSimulation(deltaMs: number): void {
    const dtSeconds = Math.min(Math.max(deltaMs / 1000, 0), 0.1);
    if (dtSeconds <= 0) {
      return;
    }

    this.state.players.forEach((player, sessionId) => {
      const input = this.playerInputs.get(sessionId) ?? EMPTY_PLAYER_INPUT;
      stepPlayerMovement(player, input, dtSeconds);
      if (typeof input.seq === 'number' && input.seq > player.lastInputSeq) {
        player.lastInputSeq = input.seq;
      }
    });
  }

  private refreshMetadata(): Promise<void> | void {
    const host = this.state.players.get(this.state.hostSessionId);
    const metadata: GameMetadata = {
      gameName: this.state.gameName,
      hostName: host?.name ?? '',
      playerCount: this.state.players.size,
      maxPlayers: this.maxClients,
      createdAt: this.createdAt,
    };

    const nextKey = JSON.stringify(metadata);
    if (nextKey === this.metadataKey) {
      return;
    }
    this.metadataKey = nextKey;
    return this.setMetadata(metadata);
  }
}
