import { Room, ServerError, type Client } from 'colyseus';
import {
  CLOSE_CODES,
  MAX_PLAYERS,
  MESSAGE_TYPES,
  SIM_RATE_HZ,
  TIMINGS,
  type CreatePartyOptions,
  type ErrorPayload,
  type JoinPartyOptions,
  type KickPlayerPayload,
  type KickedPayload,
  type LobbyMetadata,
  type PingPayload,
  type PlayerInputPayload,
  type PongPayload,
  type SelectCharacterPayload,
  type SetAutoRetryPayload,
  type SetGameSettingPayload,
  type SetModePayload,
  type SetReadyPayload,
  type TransferLeaderPayload,
} from '@average.dev/jolly-jammin-shared';
import { PartyController } from '../party/PartyController';
import { PartyState } from './schema/PartyState';

/** Thin Colyseus adapter: validates transport concerns and delegates everything to PartyController. */
export class PartyRoom extends Room<{
  state: PartyState;
  metadata: LobbyMetadata;
}> {
  maxClients = MAX_PLAYERS;
  private controller!: PartyController;
  private metadataKey = '';
  private readonly createdAt = Date.now();
  private readonly pendingReconnections = new Map<string, ReturnType<Room['allowReconnection']>>();
  private readonly kickedSessions = new Set<string>();

  onCreate(options: Partial<CreatePartyOptions> = {}): void {
    this.setState(new PartyState());
    const lobbyName = PartyController.sanitizeLobbyName(
      options.lobbyName,
      `${PartyController.sanitizeName(options.playerName, 'Player')}'s Party`
    );
    this.state.lobbyName = lobbyName;

    this.controller = new PartyController(this.state, {
      emit: (event) => this.broadcast(MESSAGE_TYPES.GAME_EVENT, event),
      sendError: (sessionId, message) => this.sendTo(sessionId, MESSAGE_TYPES.ERROR, { message } satisfies ErrorPayload),
      kick: (sessionId, reason) => {
        const pending = this.pendingReconnections.get(sessionId);
        if (pending) {
          this.pendingReconnections.delete(sessionId);
          pending.reject(new Error(reason));
        }
        const client = this.clients.find((c) => c.sessionId === sessionId);
        if (!client) return;
        this.kickedSessions.add(sessionId);
        client.send(MESSAGE_TYPES.KICKED, { reason } satisfies KickedPayload);
        client.leave(CLOSE_CODES.KICKED, reason);
        // Dead/half-open sockets can stall on ws.close() waiting for the peer's close frame.
        // Force-terminate after a short grace window so reachable clients still receive KICKED + 4501.
        const ref = (client as unknown as { ref?: { readyState?: number; terminate?: () => void } }).ref;
        if (ref && typeof ref.terminate === 'function') {
          const timer = setTimeout(() => {
            if (ref.readyState !== 3) ref.terminate?.();
          }, 300);
          timer.unref?.();
        }
      },
      disband: () => {
        this.broadcast(MESSAGE_TYPES.PARTY_DISBANDED, {});
        this.clock.setTimeout(() => this.disconnect(CLOSE_CODES.DISBANDED), 150);
      },
      onChange: () => this.refreshMetadata(),
    });

    this.setPatchRate(1000 / SIM_RATE_HZ);
    this.setSimulationInterval((deltaMs) => this.controller.tick(deltaMs / 1000), 1000 / SIM_RATE_HZ);
    this.registerMessages();
    void this.refreshMetadata();
  }

  /** Registers a message handler that cannot take the whole room down if it throws. */
  private on<P = undefined>(type: string, handler: (client: Client, payload: P) => void): void {
    this.onMessage(type, (client: Client, payload: P) => {
      try {
        handler(client, payload);
      } catch (error) {
        console.error(`[PartyRoom ${this.roomId}] '${type}' handler failed:`, error);
      }
    });
  }

  private registerMessages(): void {
    this.on(MESSAGE_TYPES.SELECT_CHARACTER, (client, payload: SelectCharacterPayload) =>
      this.controller.selectCharacter(client.sessionId, payload?.characterId)
    );
    this.on(MESSAGE_TYPES.SET_READY, (client, payload: SetReadyPayload) =>
      this.controller.setReady(client.sessionId, payload?.ready)
    );
    this.on(MESSAGE_TYPES.SET_MODE, (client, payload: SetModePayload) =>
      this.controller.setMode(client.sessionId, payload)
    );
    this.on(MESSAGE_TYPES.SET_GAME_SETTING, (client, payload: SetGameSettingPayload) =>
      this.controller.setGameSetting(client.sessionId, payload)
    );
    this.on(MESSAGE_TYPES.START_PARTY, (client) => this.controller.startParty(client.sessionId));
    this.on(MESSAGE_TYPES.TRY_AGAIN, (client) => this.controller.tryAgain(client.sessionId));
    this.on(MESSAGE_TYPES.SET_AUTO_RETRY, (client, payload: SetAutoRetryPayload) =>
      this.controller.setAutoRetry(client.sessionId, payload)
    );
    this.on(MESSAGE_TYPES.KICK_PLAYER, (client, payload: KickPlayerPayload) =>
      this.controller.kickPlayer(client.sessionId, payload?.sessionId)
    );
    this.on(MESSAGE_TYPES.TRANSFER_LEADER, (client, payload: TransferLeaderPayload) =>
      this.controller.transferLeader(client.sessionId, payload?.sessionId)
    );
    this.on(MESSAGE_TYPES.DISBAND_PARTY, (client) => this.controller.disbandParty(client.sessionId));
    this.on(MESSAGE_TYPES.END_GAME, (client) => this.controller.endGame(client.sessionId));
    this.on(MESSAGE_TYPES.ASSETS_LOADED, (client) => this.controller.assetsLoaded(client.sessionId));
    this.on(MESSAGE_TYPES.INPUT, (client, payload: PlayerInputPayload) =>
      this.controller.handleInput(client.sessionId, payload)
    );
    this.on(MESSAGE_TYPES.PAUSE_GAME, (client) => this.controller.pause(client.sessionId));
    this.on(MESSAGE_TYPES.RESUME_GAME, (client) => this.controller.resume(client.sessionId));
    this.on(MESSAGE_TYPES.RETURN_TO_LOBBY, (client) => this.controller.returnToLobby(client.sessionId));
    this.on(MESSAGE_TYPES.PING, (client, payload: PingPayload) => {
      this.controller.recordPing(client.sessionId, payload?.rttMs);
      client.send(MESSAGE_TYPES.PONG, { sentAt: payload?.sentAt ?? 0 } satisfies PongPayload);
    });
  }

  onAuth(): boolean {
    if (!this.controller.canJoin()) {
      throw new ServerError(4503, 'This party is full or already in a game.');
    }
    return true;
  }

  onJoin(client: Client, options: Partial<JoinPartyOptions> = {}): void {
    this.controller.addPlayer(client.sessionId, options.playerName);
  }

  async onLeave(client: Client, code?: number): Promise<void> {
    const wasKicked = this.kickedSessions.delete(client.sessionId);
    const consented =
      wasKicked ||
      code === CLOSE_CODES.KICKED ||
      code === CLOSE_CODES.DISBANDED ||
      code === CLOSE_CODES.CONSENTED ||
      code === CLOSE_CODES.SERVER_SHUTDOWN ||
      code === 1000;
    // Hold a seat open mid-game or when other players remain in a lobby so everyone sees
    // the red reconnecting indicator. A solo player dropping from the lobby leaves immediately
    // so empty rooms disappear right away.
    const holdSeat = !consented && (this.state.phase !== 'lobby' || this.state.players.size > 1);
    if (holdSeat) {
      this.controller.markDisconnected(client.sessionId);
      const reconnection = this.allowReconnection(client, TIMINGS.reconnectSeconds);
      this.pendingReconnections.set(client.sessionId, reconnection);
      try {
        await reconnection;
        this.pendingReconnections.delete(client.sessionId);
        this.controller.markReconnected(client.sessionId);
        return;
      } catch {
        this.pendingReconnections.delete(client.sessionId);
        /* reconnection window expired or cancelled (e.g. kicked) */
      }
    }
    this.controller.removePlayer(client.sessionId);
  }

  private sendTo(sessionId: string, type: string, payload: unknown): void {
    this.clients.find((c) => c.sessionId === sessionId)?.send(type, payload);
  }

  private refreshMetadata(): Promise<void> | void {
    const leader = this.controller?.leader;
    const metadata: LobbyMetadata = {
      lobbyName: this.state.lobbyName,
      leaderName: leader?.name ?? '',
      phase: this.state.phase,
      playerCount: this.controller.connectedCount,
      maxPlayers: MAX_PLAYERS,
      createdAt: this.createdAt,
    };
    const key = JSON.stringify(metadata);
    if (key === this.metadataKey) return;
    this.metadataKey = key;
    return this.setMetadata(metadata);
  }
}
