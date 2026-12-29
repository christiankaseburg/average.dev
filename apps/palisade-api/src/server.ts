import { createServer, type Server as HttpServer } from 'node:http';
import { monitor } from '@colyseus/monitor';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { Server, matchMaker } from 'colyseus';
import cors from 'cors';
import express, { type Express } from 'express';
import {
  DEFAULT_GAME_MAP_ID,
  DEFAULT_GAME_MODE,
  DEFAULT_GAME_NAME,
  MAX_PLAYERS,
  PALISADE_ROOM_NAME,
  type GameMetadata,
  type GameSummary,
  type HealthResponse,
} from '@average.dev/palisade-shared';
import type { AppConfig } from './config/env';
import { logger } from './observability';
import { GameRoom } from './rooms/GameRoom';

export interface PalisadeServerInstance {
  app: Express;
  httpServer: HttpServer;
  gameServer: Server;
}

const DEV_LAN_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|[^/]+\.local)(:\d+)?$/i;

export function isAllowedCorsOrigin(
  origin: string | undefined,
  config: Pick<AppConfig, 'corsOrigin' | 'nodeEnv'>
): boolean {
  if (!origin) {
    return true;
  }
  if (config.corsOrigin === '*') {
    return true;
  }
  const allowed = config.corsOrigin
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (allowed.includes(origin)) {
    return true;
  }
  return config.nodeEnv !== 'production' && DEV_LAN_ORIGIN_REGEX.test(origin);
}

export function createPalisadeServer(config: AppConfig): PalisadeServerInstance {
  const startedAtMs = Date.now();
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    cors({
      origin: (origin, callback) => callback(null, isAllowedCorsOrigin(origin, config)),
    })
  );
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    const payload: HealthResponse = {
      status: 'ok',
      server: 'palisade-api',
      uptimeSeconds: Math.floor((Date.now() - startedAtMs) / 1000),
      timestamp: new Date().toISOString(),
    };
    res.json(payload);
  });

  app.get('/api/games', (_req, res) => {
    matchMaker
      .query({ name: PALISADE_ROOM_NAME })
      .then((rooms) => {
        const games: GameSummary[] = rooms
          .filter((room) => room.clients > 0)
          .map((room) => {
            const meta = (room.metadata ?? {}) as Partial<GameMetadata>;
            return {
              roomId: room.roomId,
              gameName: meta.gameName ?? DEFAULT_GAME_NAME,
              hostName: meta.hostName ?? '',
              playerCount: room.clients,
              maxPlayers: meta.maxPlayers ?? MAX_PLAYERS,
              phase: meta.phase ?? 'lobby',
              mapId: meta.mapId ?? DEFAULT_GAME_MAP_ID,
              gameMode: meta.gameMode ?? DEFAULT_GAME_MODE,
              createdAt: meta.createdAt ?? 0,
            };
          });
        res.json({ games });
      })
      .catch((error: unknown) => {
        logger.error({ err: error }, 'Failed to query games');
        res.status(500).json({ error: 'Failed to query games' });
      });
  });

  const httpServer = createServer(app);
  const gameServer = new Server({
    transport: new WebSocketTransport({ server: httpServer }),
  });
  gameServer.define(PALISADE_ROOM_NAME, GameRoom).enableRealtimeListing();

  if (config.enableColyseusMonitor) {
    app.use('/colyseus', monitor());
  }

  return { app, httpServer, gameServer };
}
