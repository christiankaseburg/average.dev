import { createServer, type Server as HttpServer } from 'node:http';
import { monitor } from '@colyseus/monitor';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { Server, matchMaker } from 'colyseus';
import cors from 'cors';
import express, { type Express } from 'express';
import {
  DEFAULT_GAME_TYPE,
  ROOM_NAMES,
  isValidGameType,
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

const DEV_LAN_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|[^/]+\.local)(:\d+)?$/i;

export function isAllowedCorsOrigin(
  origin: string | undefined,
  config: Pick<AppConfig, 'corsOrigin' | 'nodeEnv'>
): boolean {
  if (!origin) return true;
  if (config.corsOrigin === '*') return true;

  const allowedOrigins = config.corsOrigin
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (allowedOrigins.includes(origin)) return true;

  if (config.nodeEnv !== 'production' && DEV_LAN_ORIGIN_REGEX.test(origin)) {
    return true;
  }

  return false;
}

export function createBarrowfolkServer(config: AppConfig): BarrowfolkServerInstance {
  const startedAtMs = Date.now();
  const app = express();
  const matchRepository = createMatchRepository(config);

  app.use(
    cors({
      origin: (origin, callback) => {
        callback(null, isAllowedCorsOrigin(origin, config));
      },
    })
  );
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
            gameType: isValidGameType(meta.gameType) ? meta.gameType : DEFAULT_GAME_TYPE,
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
    .define(ROOM_NAMES.BATTLE_ROYALE, BattleRoyaleRoom, { matchRepository })
    .enableRealtimeListing();

  if (config.enableColyseusMonitor) {
    app.use('/colyseus', monitor());
  }

  return { app, httpServer, gameServer, matchRepository };
}
