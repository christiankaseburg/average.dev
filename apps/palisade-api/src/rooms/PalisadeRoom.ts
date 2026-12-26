import { Room, type Client } from 'colyseus';
import {
  DEFAULT_GAME_NAME,
  DEFAULT_PLAYER_NAME,
  MAX_GAME_NAME_LENGTH,
  MAX_PLAYERS,
  SIM_RATE_HZ,
  assignPlayerColor,
  computePlayerSpawnPosition,
  sanitizeDisplayName,
  type CreateGameOptions,
  type GameMetadata,
  type JoinGameOptions,
} from '@average.dev/palisade-shared';
import { PalisadeState, PlayerBoxSchema } from './schema/PalisadeState';

export class PalisadeRoom extends Room<{
  state: PalisadeState;
  metadata: GameMetadata;
}> {
  maxClients = MAX_PLAYERS;
  autoDispose = true;

  private nextJoinOrder = 0;
  private metadataKey = '';
  private createdAt = Date.now();

  onCreate(options: Partial<CreateGameOptions> = {}): void {
    this.createdAt = Date.now();
    this.nextJoinOrder = 0;

    const state = new PalisadeState();
    state.gameName = sanitizeDisplayName(
      options.gameName,
      DEFAULT_GAME_NAME,
      MAX_GAME_NAME_LENGTH
    );
    state.createdAt = this.createdAt;
    this.setState(state);

    this.setPatchRate(1000 / SIM_RATE_HZ);
    void this.refreshMetadata();
  }

  onJoin(client: Client, options: Partial<JoinGameOptions> = {}): void {
    const joinOrder = this.nextJoinOrder;
    this.nextJoinOrder += 1;

    const spawn = computePlayerSpawnPosition(joinOrder);
    const player = new PlayerBoxSchema();
    player.sessionId = client.sessionId;
    player.name = sanitizeDisplayName(options.playerName, `${DEFAULT_PLAYER_NAME} ${joinOrder + 1}`);
    player.color = assignPlayerColor(joinOrder);
    player.x = spawn.x;
    player.y = spawn.y;
    player.z = spawn.z;
    player.joinOrder = joinOrder;
    player.connected = true;

    this.state.players.set(client.sessionId, player);
    if (!this.state.hostSessionId) {
      this.state.hostSessionId = client.sessionId;
    }

    void this.refreshMetadata();
  }

  async onLeave(client: Client): Promise<void> {
    this.state.players.delete(client.sessionId);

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
    this.state.players.clear();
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
