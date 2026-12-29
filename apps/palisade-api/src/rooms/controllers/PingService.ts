import type { Client } from 'colyseus';
import { SERVER_EVENTS, type PlayerPongPayload } from '@average.dev/palisade-shared';
import type { RoomRuntimeContext } from './types';

const PING_INTERVAL_MS = 2000;
const PING_STALL_TIMEOUT_MS = 3200;

interface PingTracker {
  seq: number;
  sentAtMs: number;
  awaitingPong: boolean;
  lastPingSentAtMs: number;
}

/**
 * Tracks per-client ping/pong RTT heartbeats and stall timeouts.
 */
export class PingService {
  private readonly pingTrackers = new Map<string, PingTracker>();

  constructor(private readonly ctx: RoomRuntimeContext) {}

  reset(): void {
    this.pingTrackers.clear();
  }

  initClient(client: Client): void {
    const now = Date.now();
    this.pingTrackers.set(client.sessionId, {
      seq: 1,
      sentAtMs: now,
      awaitingPong: true,
      lastPingSentAtMs: now,
    });
    this.ctx.sendEvent(client, SERVER_EVENTS.PLAYER_PING, { seq: 1 });
  }

  removeClient(sessionId: string): void {
    this.pingTrackers.delete(sessionId);
  }

  handlePlayerPong(client: Client, payload: unknown): void {
    const player = this.ctx.state.players.get(client.sessionId);
    const tracker = this.pingTrackers.get(client.sessionId);
    if (!player || !tracker || typeof payload !== 'object' || payload === null) {
      return;
    }
    const record = payload as Partial<PlayerPongPayload>;
    if (!tracker.awaitingPong || record.seq !== tracker.seq) {
      return;
    }
    const rttMs = Math.max(0, Math.round(Date.now() - tracker.sentAtMs));
    tracker.awaitingPong = false;
    player.pingMs = Math.min(9999, rttMs);
  }

  updateHeartbeats(nowMs: number): void {
    const clientList = this.ctx.getClients();
    for (const [sessionId, tracker] of this.pingTrackers.entries()) {
      const player = this.ctx.state.players.get(sessionId);
      if (!player) {
        continue;
      }
      if (tracker.awaitingPong && nowMs - tracker.sentAtMs > PING_STALL_TIMEOUT_MS) {
        player.pingMs = Math.max(player.pingMs, PING_STALL_TIMEOUT_MS);
      }
      if (nowMs - tracker.lastPingSentAtMs < PING_INTERVAL_MS) {
        continue;
      }
      const client = clientList.find((entry) => entry.sessionId === sessionId);
      if (!client) {
        continue;
      }
      tracker.seq += 1;
      tracker.sentAtMs = nowMs;
      tracker.lastPingSentAtMs = nowMs;
      tracker.awaitingPong = true;
      this.ctx.sendEvent(client, SERVER_EVENTS.PLAYER_PING, { seq: tracker.seq });
    }
  }
}
