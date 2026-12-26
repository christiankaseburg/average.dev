import { describe, expect, it } from 'vitest';
import { extractRoomIdFromInput } from './colyseusClient';

describe('extractRoomIdFromInput', () => {
  it('returns raw room codes trimmed', () => {
    expect(extractRoomIdFromInput('  XyZ987  ')).toBe('XyZ987');
  });

  it('extracts roomId from a full shared URL', () => {
    expect(extractRoomIdFromInput('http://192.168.1.10:4203/game/room-42?ref=share')).toBe(
      'room-42'
    );
    expect(extractRoomIdFromInput('/game/abc123')).toBe('abc123');
  });

  it('returns empty string for blank input', () => {
    expect(extractRoomIdFromInput('   ')).toBe('');
  });
});
