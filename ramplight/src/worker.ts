// Standalone scan worker, for running scans on separate machines from the web server.
import { assertProductionConfig, config } from './config.ts';
import { initDb } from './db.ts';
import { startWorker, stopWorker } from './jobs.ts';
import { closeBrowser } from './scanner.ts';
import { pagesForUser } from './worker-common.ts';

assertProductionConfig();
initDb(config.databasePath);
startWorker(pagesForUser);
console.log(`${config.appName} worker started (concurrency ${config.workerConcurrency})`);
const shutdown = async () => {
  stopWorker();
  await closeBrowser();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
