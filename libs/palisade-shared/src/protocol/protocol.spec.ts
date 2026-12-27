import { describe, expect, it } from 'vitest';
import { CLIENT_COMMANDS } from './commands';
import { SERVER_EVENTS } from './events';

describe('palisade-shared protocol constants', () => {
  it('uses directional cmd: and evt: prefixes across all protocol constants', () => {
    for (const command of Object.values(CLIENT_COMMANDS)) {
      expect(command.startsWith('cmd:')).toBe(true);
    }
    for (const event of Object.values(SERVER_EVENTS)) {
      expect(event.startsWith('evt:')).toBe(true);
    }
  });
});
