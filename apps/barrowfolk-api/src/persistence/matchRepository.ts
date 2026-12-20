import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { MatchRecord } from '@average.dev/barrowfolk-shared';
import type { AppConfig } from '../config/env';

export interface MatchRepository {
  recordMatch(record: MatchRecord): Promise<void>;
  getRecentMatches(limit?: number): Promise<MatchRecord[]>;
  close(): void;
}

export class InMemoryMatchRepository implements MatchRepository {
  private readonly records: MatchRecord[] = [];

  async recordMatch(record: MatchRecord): Promise<void> {
    this.records.push({ ...record });
  }

  async getRecentMatches(limit = 20): Promise<MatchRecord[]> {
    return [...this.records]
      .sort((a, b) => b.endedAt.localeCompare(a.endedAt))
      .slice(0, limit);
  }

  close(): void {
    // Nothing to release for in-memory storage.
  }
}

interface MatchRow {
  id: string;
  room_id: string;
  lobby_name: string;
  winner_session_id: string;
  winner_name: string;
  player_count: number;
  started_at: string;
  ended_at: string;
}

export class SqliteMatchRepository implements MatchRepository {
  private readonly db: DatabaseSync;

  constructor(databaseUrl: string) {
    if (databaseUrl !== ':memory:') {
      const resolvedPath = path.resolve(databaseUrl);
      fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
      this.db = new DatabaseSync(resolvedPath);
    } else {
      this.db = new DatabaseSync(':memory:');
    }

    this.initializeSchema();
  }

  private initializeSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS matches (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        lobby_name TEXT NOT NULL,
        winner_session_id TEXT NOT NULL,
        winner_name TEXT NOT NULL,
        player_count INTEGER NOT NULL,
        started_at TEXT NOT NULL,
        ended_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_matches_ended_at ON matches(ended_at DESC);
    `);
  }

  async recordMatch(record: MatchRecord): Promise<void> {
    const stmt = this.db.prepare(`
      INSERT INTO matches (
        id, room_id, lobby_name, winner_session_id, winner_name,
        player_count, started_at, ended_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      record.id,
      record.roomId,
      record.lobbyName,
      record.winnerSessionId,
      record.winnerName,
      record.playerCount,
      record.startedAt,
      record.endedAt
    );
  }

  async getRecentMatches(limit = 20): Promise<MatchRecord[]> {
    const stmt = this.db.prepare(`
      SELECT
        id, room_id, lobby_name, winner_session_id, winner_name,
        player_count, started_at, ended_at
      FROM matches
      ORDER BY ended_at DESC
      LIMIT ?
    `);

    const rows = stmt.all(limit) as unknown as MatchRow[];
    return rows.map((row) => ({
      id: row.id,
      roomId: row.room_id,
      lobbyName: row.lobby_name,
      winnerSessionId: row.winner_session_id,
      winnerName: row.winner_name,
      playerCount: row.player_count,
      startedAt: row.started_at,
      endedAt: row.ended_at,
    }));
  }

  close(): void {
    this.db.close();
  }
}

export function createMatchRepository(
  config: Pick<AppConfig, 'databaseDriver' | 'databaseUrl'>
): MatchRepository {
  if (config.databaseDriver === 'memory') {
    return new InMemoryMatchRepository();
  }
  return new SqliteMatchRepository(config.databaseUrl);
}
