import { describe, expect, it } from 'vitest';
import { sanitizeChatSendPayload } from './chat';
import { MAX_CHAT_MESSAGE_LENGTH } from './constants';

describe('palisade-shared chat helpers', () => {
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
