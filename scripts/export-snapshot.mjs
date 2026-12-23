import { resolve } from 'node:path';
import { exportSnapshot, saveSnapshot } from '../server/snapshot.mjs';

const db = process.env.DB_PATH || resolve('data/air-quality.sqlite');
const path = process.argv[2] || resolve('outputs/airmap-snapshot.json.gz');
const snapshot = exportSnapshot(db);
await saveSnapshot(snapshot, path);
console.log('Exported %d stations to %s', snapshot.stations.length, path);
