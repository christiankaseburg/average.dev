export interface WebAppConfig {
  apiHttpUrl: string;
  apiWsUrl: string;
}

export const appConfig: WebAppConfig = {
  apiHttpUrl: import.meta.env.VITE_API_HTTP_URL || 'http://localhost:2568',
  apiWsUrl: import.meta.env.VITE_API_WS_URL || 'ws://localhost:2568',
};
