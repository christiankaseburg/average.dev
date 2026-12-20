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
 * Derives API HTTP/WS URLs from the current browser hostname so accessing
 * localhost connects to localhost:2568 while accessing via a LAN IP on a phone
 * automatically connects to <LAN-IP>:2568. Explicit env overrides always win.
 */
export function resolveWebAppConfig(
  env: WebAppEnvInput = {},
  loc?: LocationLike
): WebAppConfig {
  const hostname = loc?.hostname || 'localhost';
  const isHttps = loc?.protocol === 'https:';
  const httpProto = isHttps ? 'https:' : 'http:';
  const wsProto = isHttps ? 'wss:' : 'ws:';
  const apiPort = env.VITE_API_PORT?.trim() || '2568';

  return {
    apiHttpUrl: env.VITE_API_HTTP_URL?.trim() || `${httpProto}//${hostname}:${apiPort}`,
    apiWsUrl: env.VITE_API_WS_URL?.trim() || `${wsProto}//${hostname}:${apiPort}`,
  };
}

export const appConfig: WebAppConfig = resolveWebAppConfig(
  {
    VITE_API_HTTP_URL: import.meta.env.VITE_API_HTTP_URL,
    VITE_API_WS_URL: import.meta.env.VITE_API_WS_URL,
    VITE_API_PORT: import.meta.env.VITE_API_PORT,
  },
  typeof window !== 'undefined' ? window.location : undefined
);
