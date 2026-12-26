import { DEFAULT_API_PORT } from '@average.dev/palisade-shared';

export interface WebAppConfig {
  apiHttpUrl: string;
  apiWsUrl: string;
}

export interface WebAppEnvInput {
  VITE_API_HTTP_URL?: string;
  VITE_API_WS_URL?: string;
  VITE_API_PORT?: string;
}

export type LocationLike = Pick<Location, 'hostname' | 'protocol'>;

/**
 * Resolves API HTTP/WebSocket URLs from the current browser hostname so
 * desktop localhost hits localhost:2570 and mobile devices on the same LAN
 * automatically hit <LAN-IP>:2570. Explicit env vars always take precedence.
 */
export function resolveAppConfig(
  env: WebAppEnvInput = {},
  loc?: LocationLike
): WebAppConfig {
  const hostname = loc?.hostname || 'localhost';
  const isHttps = loc?.protocol === 'https:';
  const httpProto = isHttps ? 'https:' : 'http:';
  const wsProto = isHttps ? 'wss:' : 'ws:';
  const apiPort = env.VITE_API_PORT?.trim() || String(DEFAULT_API_PORT);

  return {
    apiHttpUrl: env.VITE_API_HTTP_URL?.trim() || `${httpProto}//${hostname}:${apiPort}`,
    apiWsUrl: env.VITE_API_WS_URL?.trim() || `${wsProto}//${hostname}:${apiPort}`,
  };
}

export const appConfig: WebAppConfig = resolveAppConfig(
  {
    VITE_API_HTTP_URL: import.meta.env.VITE_API_HTTP_URL,
    VITE_API_WS_URL: import.meta.env.VITE_API_WS_URL,
    VITE_API_PORT: import.meta.env.VITE_API_PORT,
  },
  typeof window !== 'undefined' ? window.location : undefined
);
