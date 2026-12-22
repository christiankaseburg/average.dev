interface RawEnv {
  VITE_API_HOST?: string;
  VITE_API_PORT?: string;
  VITE_API_SECURE?: string;
}

export interface AppConfig {
  apiHttpUrl: string;
  apiWsUrl: string;
}

export function resolveConfig(
  env: RawEnv,
  location: Pick<Location, 'hostname' | 'protocol'>
): AppConfig {
  const host = env.VITE_API_HOST?.trim() || location.hostname || 'localhost';
  const port = env.VITE_API_PORT?.trim() || '2569';
  const secure = env.VITE_API_SECURE === 'true' || location.protocol === 'https:';
  return {
    apiHttpUrl: `${secure ? 'https' : 'http'}://${host}:${port}`,
    apiWsUrl: `${secure ? 'wss' : 'ws'}://${host}:${port}`,
  };
}

export const appConfig: AppConfig = resolveConfig(
  {
    VITE_API_HOST: import.meta.env.VITE_API_HOST,
    VITE_API_PORT: import.meta.env.VITE_API_PORT,
    VITE_API_SECURE: import.meta.env.VITE_API_SECURE,
  },
  window.location
);
