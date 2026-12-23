import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { loadSnapshot, writePagesData } from '../server/snapshot.mjs';
import { newestSnapshot } from './snapshot-set.mjs';

const args = process.argv.slice(2);
const directory = args[0] === '--directory' ? args[1] : null;
const snapshot = directory
  ? ((await newestSnapshot(directory))?.data ?? null)
  : args[0]
    ? await loadSnapshot(args[0])
    : null;
const paused = directory
  ? existsSync(resolve(directory, 'airmap-paused.txt'))
  : false;
await writePagesData(snapshot, resolve('dist/data'), paused);
console.log(
  snapshot
    ? 'Published snapshot from ' + new Date(snapshot.generatedAt).toISOString()
    : 'No published snapshot yet; generated an explicit empty state.',
);
