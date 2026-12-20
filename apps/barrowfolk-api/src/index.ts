import { loadConfig } from './config/env';
import { createBarrowfolkServer } from './server';

const config = loadConfig();
const { gameServer, matchRepository } = createBarrowfolkServer(config);

gameServer
  .listen(config.port)
  .then(() => {
    console.log(
      `Barrowfolk API listening on http://localhost:${config.port} (db: ${config.databaseDriver}, env: ${config.nodeEnv})`
    );
  })
  .catch((error: unknown) => {
    console.error('Failed to start Barrowfolk API:', error);
    matchRepository.close();
    process.exit(1);
  });

const shutdown = (): void => {
  matchRepository.close();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
