import { createServer, type Server as HttpServer } from 'node:http';
import { monitor } from '@colyseus/monitor';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { Server, matchMaker } from 'colyseus';
import cors from 'cors';
import express, { type Express } from 'express';
import {
  MAX_PLAYERS,
  ROOM_NAME,
  type HealthResponse,
  type LobbyMetadata,
  type LobbySummary,
} from '@average.dev/christmas-party-shared';
import type { AppConfig } from './config/env';
import { PartyRoom } from './rooms/PartyRoom';

export interface PartyServerInstance {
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
  if (!origin) return true;
  if (config.corsOrigin === '*') return true;
  const allowed = config.corsOrigin
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (allowed.includes(origin)) return true;
  return config.nodeEnv !== 'production' && DEV_LAN_ORIGIN_REGEX.test(origin);
}

export function createPartyServer(config: AppConfig): PartyServerInstance {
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
      server: 'christmas-party-api',
      uptimeSeconds: Math.floor((Date.now() - startedAtMs) / 1000),
      timestamp: new Date().toISOString(),
    };
    res.json(payload);
  });

  app.get('/api/lobbies', (_req, res) => {
    matchMaker
      .query({ name: ROOM_NAME })
      .then((rooms) => {
        const lobbies: LobbySummary[] = rooms
          .filter((room) => room.clients > 0)
          .map((room) => {
          const meta = (room.metadata ?? {}) as Partial<LobbyMetadata>;
          return {
            roomId: room.roomId,
            lobbyName: meta.lobbyName ?? 'Christmas Party',
            leaderName: meta.leaderName ?? '',
            phase: meta.phase ?? 'lobby',
            playerCount: room.clients,
            maxPlayers: meta.maxPlayers ?? MAX_PLAYERS,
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
    transport: new WebSocketTransport({ server: httpServer }),
  });
  gameServer.define(ROOM_NAME, PartyRoom).enableRealtimeListing();

  if (config.enableColyseusMonitor) {
    app.use('/colyseus', monitor());
  }

  return { app, httpServer, gameServer };
}
