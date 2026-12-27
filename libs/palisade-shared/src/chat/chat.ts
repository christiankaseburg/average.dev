import { MAX_CHAT_MESSAGE_LENGTH } from './constants';
import type { ChatSendPayload } from './types';

/**
 * Validates and normalizes an untrusted client `cmd:chat:send` payload.
 */
export function sanitizeChatSendPayload(raw: unknown): ChatSendPayload | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const record = raw as { text?: unknown };
  if (typeof record.text !== 'string') {
    return null;
  }
  const cleaned = record.text.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return null;
  }
  return { text: cleaned.slice(0, MAX_CHAT_MESSAGE_LENGTH) };
}
