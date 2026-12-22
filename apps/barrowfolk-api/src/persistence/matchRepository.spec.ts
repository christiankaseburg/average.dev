import { describe, expect, it } from 'vitest';
import type { MatchRecord } from '@average.dev/barrowfolk-shared';
import {
  InMemoryMatchRepository,
  SqliteMatchRepository,
  createMatchRepository,
} from './matchRepository';

const sampleMatches: MatchRecord[] = [
  {
    id: 'match-1',
    roomId: 'room-a',
    lobbyName: 'Barrow Keep',
    gameType: 'battle_royale',
    winnerSessionId: 's-1',
    winnerName: 'Alden',
    playerCount: 4,
    startedAt: '2026-12-19T18:00:00.000Z',
    endedAt: '2026-12-19T18:10:00.000Z',
  },
  {
    id: 'match-2',
    roomId: 'room-b',
    lobbyName: 'Ash Moor',
    gameType: 'battle_royale',
    winnerSessionId: 's-2',
    winnerName: 'Rowan',
    playerCount: 8,
    startedAt: '2026-12-19T19:00:00.000Z',
    endedAt: '2026-12-19T19:12:00.000Z',
  },
];

describe('matchRepository', () => {
  it('stores and retrieves recent matches in memory ordered by endedAt DESC', async () => {
    const repo = new InMemoryMatchRepository();
    await repo.recordMatch(sampleMatches[0]);
    await repo.recordMatch(sampleMatches[1]);

    const recent = await repo.getRecentMatches(10);
    expect(recent.map((m) => m.id)).toEqual(['match-2', 'match-1']);
    repo.close();
  });

  it('stores and retrieves recent matches in SQLite ordered by endedAt DESC', async () => {
    const repo = new SqliteMatchRepository(':memory:');
    try {
      await repo.recordMatch(sampleMatches[0]);
      await repo.recordMatch(sampleMatches[1]);

      const recent = await repo.getRecentMatches(1);
      expect(recent).toHaveLength(1);
      expect(recent[0]).toEqual(sampleMatches[1]);
    } finally {
      repo.close();
    }
  });

  it('selects the right repository implementation based on driver config', () => {
    const memoryRepo = createMatchRepository({
      databaseDriver: 'memory',
      databaseUrl: ':memory:',
    });
    const sqliteRepo = createMatchRepository({
      databaseDriver: 'sqlite',
      databaseUrl: ':memory:',
    });

    expect(memoryRepo).toBeInstanceOf(InMemoryMatchRepository);
    expect(sqliteRepo).toBeInstanceOf(SqliteMatchRepository);
    memoryRepo.close();
    sqliteRepo.close();
  });
});
