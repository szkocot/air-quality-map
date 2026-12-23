import { resolve } from 'node:path';
import { loadSnapshot, writePagesData } from '../server/snapshot.mjs';

const snapshot = process.argv[2] ? await loadSnapshot(process.argv[2]) : null;
await writePagesData(snapshot, resolve('dist/data'));
console.log(
  snapshot
    ? 'Published snapshot from ' + new Date(snapshot.generatedAt).toISOString()
    : 'No published snapshot yet; generated an explicit empty state.',
);
