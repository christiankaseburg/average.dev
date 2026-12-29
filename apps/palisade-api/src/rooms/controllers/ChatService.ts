import type { Client } from 'colyseus';
import {
  SERVER_EVENTS,
  sanitizeChatSendPayload,
  type ChatMessageEventPayload,
} from '@average.dev/palisade-shared';
import type { RoomRuntimeContext } from './types';

/**
 * Sanitizes incoming chat messages and broadcasts player/system entries.
 */
export class ChatService {
  private nextChatSeq = 0;

  constructor(private readonly ctx: RoomRuntimeContext) {}

  reset(): void {
    this.nextChatSeq = 0;
  }

  broadcastChatEntry(
    entry: Omit<ChatMessageEventPayload, 'id' | 'timestamp'>
  ): void {
    this.nextChatSeq += 1;
    this.ctx.broadcastEvent(SERVER_EVENTS.CHAT_MESSAGE, {
      ...entry,
      id: `chat_${this.nextChatSeq}`,
      timestamp: Date.now(),
    });
  }

  broadcastSystemMessage(text: string): void {
    this.broadcastChatEntry({ kind: 'system', text });
  }

  handleChatSend(client: Client, payload: unknown): void {
    const player = this.ctx.state.players.get(client.sessionId);
    if (!player) {
      return;
    }
    const sanitized = sanitizeChatSendPayload(payload);
    if (!sanitized) {
      return;
    }
    this.broadcastChatEntry({
      kind: 'player',
      senderName: player.name,
      senderColor: player.color,
      senderSessionId: player.sessionId,
      text: sanitized.text,
    });
  }
}
