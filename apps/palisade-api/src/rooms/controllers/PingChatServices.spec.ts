import type { Client } from 'colyseus';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SERVER_EVENTS } from '@average.dev/palisade-shared';
import { GameState, PlayerSchema } from '../schema/GameState';
import { ChatService } from './ChatService';
import { PingService } from './PingService';
import type { RoomRuntimeContext } from './types';

function makeHarness(clients: Client[] = []) {
  const state = new GameState();
  const alice = new PlayerSchema();
  alice.sessionId = 'alice';
  alice.name = 'Alice';
  alice.color = '#ffaa00';
  state.players.set('alice', alice);

  const sendEvent = vi.fn();
  const broadcastEvent = vi.fn();

  const runtime = {
    get state() {
      return state;
    },
    getClients: () => clients,
    sendEvent,
    broadcastEvent,
  } as unknown as RoomRuntimeContext;

  return { state, alice, sendEvent, broadcastEvent, runtime };
}

describe('PingService & ChatService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('tracks RTT ping/pong and stalls unresponsive clients', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);

    const client = { sessionId: 'alice' } as Client;
    const h = makeHarness([client]);
    const ping = new PingService(h.runtime);

    ping.initClient(client);
    expect(h.sendEvent).toHaveBeenCalledWith(client, SERVER_EVENTS.PLAYER_PING, { seq: 1 });

    vi.setSystemTime(1042);
    ping.handlePlayerPong(client, { seq: 1 });
    expect(h.alice.pingMs).toBe(42);

    // Trigger next heartbeat after interval
    vi.setSystemTime(3100);
    ping.updateHeartbeats(3100);
    expect(h.sendEvent).toHaveBeenCalledWith(client, SERVER_EVENTS.PLAYER_PING, { seq: 2 });

    // No pong for > 3200ms triggers stall floor
    vi.setSystemTime(6500);
    ping.updateHeartbeats(6500);
    expect(h.alice.pingMs).toBeGreaterThanOrEqual(3200);
  });

  it('sanitizes player chat and emits sequential ids', () => {
    const client = { sessionId: 'alice' } as Client;
    const h = makeHarness([client]);
    const chat = new ChatService(h.runtime);

    chat.handleChatSend(client, { text: '   Hello world!   ' });
    expect(h.broadcastEvent).toHaveBeenCalledWith(
      SERVER_EVENTS.CHAT_MESSAGE,
      expect.objectContaining({
        id: 'chat_1',
        kind: 'player',
        senderName: 'Alice',
        text: 'Hello world!',
      })
    );

    chat.broadcastSystemMessage('Wave incoming');
    expect(h.broadcastEvent).toHaveBeenCalledWith(
      SERVER_EVENTS.CHAT_MESSAGE,
      expect.objectContaining({
        id: 'chat_2',
        kind: 'system',
        text: 'Wave incoming',
      })
    );
  });
});
