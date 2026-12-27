import { describe, expect, it } from 'vitest';
import { MAX_CHAT_MESSAGE_LENGTH } from './constants';
import {
  CLIENT_COMMANDS,
  SERVER_EVENTS,
  sanitizeChatSendPayload,
} from './protocol';

describe('palisade-shared protocol helpers', () => {
  it('uses directional cmd: and evt: prefixes across all protocol constants', () => {
    for (const command of Object.values(CLIENT_COMMANDS)) {
      expect(command.startsWith('cmd:')).toBe(true);
    }
    for (const event of Object.values(SERVER_EVENTS)) {
      expect(event.startsWith('evt:')).toBe(true);
    }
  });

  it('sanitizes chat send payloads and rejects blank or invalid entries', () => {
    expect(sanitizeChatSendPayload(null)).toBeNull();
    expect(sanitizeChatSendPayload({ text: 123 })).toBeNull();
    expect(sanitizeChatSendPayload({ text: '   \n\t  ' })).toBeNull();

    expect(sanitizeChatSendPayload({ text: '  Hello   realm! \n ' })).toEqual({
      text: 'Hello realm!',
    });

    const longMessage = 'x'.repeat(MAX_CHAT_MESSAGE_LENGTH + 40);
    expect(sanitizeChatSendPayload({ text: longMessage })?.text).toHaveLength(
      MAX_CHAT_MESSAGE_LENGTH
    );
  });
});
