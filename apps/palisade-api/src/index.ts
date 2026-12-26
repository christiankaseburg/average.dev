import os from 'node:os';
import { loadConfig } from './config/env';
import { createPalisadeServer } from './server';

function getLanAddresses(): string[] {
  const addresses: string[] = [];
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal) {
        addresses.push(entry.address);
      }
    }
  }
  return addresses;
}

const config = loadConfig();
const { gameServer } = createPalisadeServer(config);

gameServer
  .listen(config.port, config.host)
  .then(() => {
    console.log(`Palisade API ready (env: ${config.nodeEnv})`);
    console.log(`  Local:   http://localhost:${config.port}`);
    if (config.host === '0.0.0.0') {
      for (const address of getLanAddresses()) {
        console.log(`  Network: http://${address}:${config.port}`);
      }
    }
  })
  .catch((error: unknown) => {
    console.error('Failed to start Palisade API', error);
    process.exit(1);
  });
