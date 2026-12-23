import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { collectRound, AccessBlocked } from '../server/public-collector.mjs';
import { saveSnapshot } from '../server/snapshot.mjs';
import { newestSnapshot, nextSnapshotName } from './snapshot-set.mjs';

const [input, output, limitArg] = process.argv.slice(2);
if (!input || !output)
  throw new Error('Usage: collect-public.mjs INPUT_DIR OUTPUT_DIR [LIMIT]');
const limit = Number(limitArg || 500);
if (!Number.isInteger(limit) || limit < 1 || limit > 500)
  throw new Error('Invalid collection limit');
await mkdir(output, { recursive: true });
const previous = await newestSnapshot(input);
let asset;
try {
  const result = await collectRound(previous?.data ?? null, { limit });
  asset = nextSnapshotName(previous?.name);
  await saveSnapshot(result, join(output, asset));
  console.error(
    'Catalog:',
    result.stations.length,
    'stations; retrieved:',
    result.collection.success,
    'failed:',
    result.collection.failures,
  );
} catch (error) {
  if (!(error instanceof AccessBlocked)) throw error;
  asset = 'airmap-paused.txt';
  await writeFile(
    join(output, asset),
    `Collection paused after HTTP ${error.status} at ${new Date().toISOString()}. Resume only after the source restriction is resolved.\n`,
  );
  console.error(
    'Provider denied or rate-limited the request; automatic collection has been paused.',
  );
}
console.log(asset);
