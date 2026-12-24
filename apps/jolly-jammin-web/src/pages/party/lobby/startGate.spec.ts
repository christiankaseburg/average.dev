import { makePlayer, makeSnapshot } from '../../../test/testUtils';
import { getStartBlockReason } from './startGate';

const ready = (overrides = {}) => makePlayer({ characterId: 'santa', isReady: true, ...overrides });

describe('getStartBlockReason', () => {
  it('allows start when everyone has a character and is ready', () => {
    const snap = makeSnapshot({
      players: [ready({ sessionId: 's1', isLeader: true }), ready({ sessionId: 's2', name: 'Bob', characterId: 'snowman' })],
    });
    expect(getStartBlockReason(snap)).toBeNull();
  });

  it('blocks with no players', () => {
    expect(getStartBlockReason(makeSnapshot({ players: [] }))).toMatch(/waiting for players/i);
  });

  it('names players that still need a character', () => {
    const snap = makeSnapshot({
      players: [ready(), makePlayer({ sessionId: 's2', name: 'Bob' })],
    });
    expect(getStartBlockReason(snap)).toBe('Bob still needs to pick a character.');
  });

  it('pluralises when several players need a character', () => {
    const snap = makeSnapshot({
      players: [makePlayer({ name: 'Al' }), makePlayer({ sessionId: 's2', name: 'Bob' })],
    });
    expect(getStartBlockReason(snap)).toBe('Al and Bob still need to pick a character.');
  });

  it('names players that are not ready', () => {
    const snap = makeSnapshot({
      players: [ready(), ready({ sessionId: 's2', name: 'Bob', characterId: 'snowman', isReady: false })],
    });
    expect(getStartBlockReason(snap)).toBe('Waiting for Bob to get ready.');
  });

  it('summarises long lists of names', () => {
    const snap = makeSnapshot({
      players: ['A', 'B', 'C', 'D'].map((name, i) => makePlayer({ sessionId: `s${i}`, name, characterId: 'santa' })),
    });
    expect(getStartBlockReason(snap)).toBe('Waiting for A, B and 2 more to get ready.');
  });

  it('blocks while a player is offline', () => {
    const snap = makeSnapshot({ players: [ready(), ready({ sessionId: 's2', name: 'Bob', connected: false })] });
    expect(getStartBlockReason(snap)).toMatch(/Bob to reconnect/);
  });

  it('requires a minigame in single mode', () => {
    const snap = makeSnapshot({ modeKind: 'single', singleMinigameId: '', players: [ready()] });
    expect(getStartBlockReason(snap)).toBe('Pick a game first.');
    expect(getStartBlockReason({ ...snap, singleMinigameId: 'frosty_tiles' })).toBeNull();
  });
});
