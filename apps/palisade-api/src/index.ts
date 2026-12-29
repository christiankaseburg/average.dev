import os from 'node:os';
import { loadConfig } from './config/env';
import {
  configureLogger,
  initTelemetry,
  logger,
  shutdownTelemetry,
} from './observability';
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

async function main(): Promise<void> {
  const config = loadConfig();
  configureLogger(config.telemetry.logLevel);
  await initTelemetry(config.telemetry);

  const { gameServer } = createPalisadeServer(config);

  let shuttingDown = false;
  const handleShutdown = (signal: NodeJS.Signals): void => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info({ event: 'server.shutdown', signal }, 'Shutting down Palisade API');
    void (async () => {
      try {
        await gameServer.gracefullyShutdown(false);
      } catch (error: unknown) {
        logger.error({ err: error }, 'Error during gameServer shutdown');
      } finally {
        await shutdownTelemetry();
        process.exit(0);
      }
    })();
  };

  process.on('SIGINT', handleShutdown);
  process.on('SIGTERM', handleShutdown);

  await gameServer.listen(config.port, config.host);
  const urls = [`http://localhost:${config.port}`];
  if (config.host === '0.0.0.0') {
    for (const address of getLanAddresses()) {
      urls.push(`http://${address}:${config.port}`);
    }
  }
  logger.info(
    {
      event: 'server.started',
      env: config.nodeEnv,
      host: config.host,
      port: config.port,
      otelEnabled: config.telemetry.enabled,
      urls,
    },
    `Palisade API ready (env: ${config.nodeEnv})`
  );
}

main().catch(async (error: unknown) => {
  logger.error({ err: error }, 'Failed to start Palisade API');
  await shutdownTelemetry();
  process.exit(1);
});
