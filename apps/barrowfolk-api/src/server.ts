import { createServer, type Server as HttpServer } from 'node:http';
import { monitor } from '@colyseus/monitor';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { Server, matchMaker } from 'colyseus';
import cors from 'cors';
import express, { type Express } from 'express';
import {
  ROOM_NAMES,
  type HealthResponse,
  type LobbyMetadata,
  type LobbySummary,
} from '@average.dev/barrowfolk-shared';
import type { AppConfig } from './config/env';
import {
  createMatchRepository,
  type MatchRepository,
} from './persistence/matchRepository';
import { BattleRoyaleRoom } from './rooms/BattleRoyaleRoom';

export interface BarrowfolkServerInstance {
  app: Express;
  httpServer: HttpServer;
  gameServer: Server;
  matchRepository: MatchRepository;
}

export function createBarrowfolkServer(config: AppConfig): BarrowfolkServerInstance {
  const startedAtMs = Date.now();
  const app = express();
  const matchRepository = createMatchRepository(config);

  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    const payload: HealthResponse = {
      status: 'ok',
      server: 'barrowfolk-api',
      database: config.databaseDriver,
      uptimeSeconds: Math.floor((Date.now() - startedAtMs) / 1000),
      timestamp: new Date().toISOString(),
    };
    res.json(payload);
  });

  app.get('/api/matches', (_req, res) => {
    matchRepository
      .getRecentMatches(20)
      .then((matches) => res.json({ matches }))
      .catch((error: unknown) => {
        console.error('Failed to load recent matches:', error);
        res.status(500).json({ error: 'Failed to load recent matches' });
      });
  });

  app.get('/api/lobbies', (_req, res) => {
    matchMaker
      .query({ name: ROOM_NAMES.BATTLE_ROYALE })
      .then((rooms) => {
        const lobbies: LobbySummary[] = rooms.map((room) => {
          const meta = (room.metadata ?? {}) as Partial<LobbyMetadata>;
          return {
            roomId: room.roomId,
            lobbyName: meta.lobbyName ?? 'Barrowfolk Arena',
            phase: meta.phase ?? 'lobby',
            hostName: meta.hostName ?? 'Open',
            playerCount: room.clients,
            maxPlayers: meta.maxPlayers ?? room.maxClients,
            createdAt: meta.createdAt ?? 0,
          };
        });
        res.json({ lobbies });
      })
      .catch((error: unknown) => {
        console.error('Failed to query lobbies:', error);
        res.status(500).json({ error: 'Failed to query lobbies' });
      });
  });

  const httpServer = createServer(app);
  const gameServer = new Server({
    transport: new WebSocketTransport({
      server: httpServer,
    }),
  });

  gameServer
    .define(ROOM_NAMES.BATTLE_ROYALE, BattleRoyaleRoom)
    .enableRealtimeListing();

  if (config.enableColyseusMonitor) {
    app.use('/colyseus', monitor());
  }

  return { app, httpServer, gameServer, matchRepository };
}
