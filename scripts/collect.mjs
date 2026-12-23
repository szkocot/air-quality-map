import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { Store } from '../server/store.mjs';
import { startCollector } from '../server/collector.mjs';

const dbPath = process.env.DB_PATH || resolve('data/air-quality.sqlite');
await mkdir(dirname(dbPath), { recursive: true });
const store = new Store(dbPath);
const collector = startCollector(store);
let stopped = false;
async function shutdown() {
  if (stopped) return;
  stopped = true;
  await collector.stop();
  store.close();
  process.exit(0);
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
console.log('AirMap collector running; no HTTP server is exposed.');
