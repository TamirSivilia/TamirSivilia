import { buildApp } from './app.ts';
import { assertProductionConfig, config } from './config.ts';
import { initDb } from './db.ts';
import { startWorker, stopWorker } from './jobs.ts';
import { closeBrowser } from './scanner.ts';
import { pagesForUser } from './worker-common.ts';

assertProductionConfig();
initDb(config.databasePath);
const app = await buildApp();
await app.listen({ port: config.port, host: config.host });
if (config.runWorker) startWorker(pagesForUser);
console.log(`${config.appName} listening on ${config.baseUrl} (worker ${config.runWorker ? 'in-process' : 'external'})`);

const shutdown = async () => {
  stopWorker();
  await app.close();
  await closeBrowser();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
