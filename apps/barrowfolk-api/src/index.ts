import os from 'node:os';
import { loadConfig } from './config/env';
import { createBarrowfolkServer } from './server';

function getLanAddresses(): string[] {
  const interfaces = os.networkInterfaces();
  const addresses: string[] = [];
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) {
        addresses.push(entry.address);
      }
    }
  }
  return addresses;
}

const config = loadConfig();
const { gameServer, matchRepository } = createBarrowfolkServer(config);

gameServer
  .listen(config.port, config.host)
  .then(() => {
    console.log(
      `Barrowfolk API ready (db: ${config.databaseDriver}, env: ${config.nodeEnv})`
    );
    console.log(`  Local:   http://localhost:${config.port}`);
    if (config.host === '0.0.0.0') {
      for (const ip of getLanAddresses()) {
        console.log(`  Network: http://${ip}:${config.port}`);
      }
    } else if (config.host !== 'localhost' && config.host !== '127.0.0.1') {
      console.log(`  Network: http://${config.host}:${config.port}`);
    }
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
