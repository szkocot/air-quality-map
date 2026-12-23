import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { loadSnapshot } from '../server/snapshot.mjs';

export const SNAPSHOT_NAMES = [
  'airmap-snapshot.json.gz',
  'airmap-snapshot-a.json.gz',
  'airmap-snapshot-b.json.gz',
];
export async function newestSnapshot(dir) {
  const files = (await readdir(dir)).filter((f) => SNAPSHOT_NAMES.includes(f));
  const usable = [];
  for (const name of files) {
    try {
      usable.push({ name, data: await loadSnapshot(join(dir, name)) });
    } catch (err) {
      console.error('Ignoring invalid snapshot asset:', name, err.message);
    }
  }
  if (files.length && !usable.length)
    throw new Error('No valid snapshot asset');
  return (
    usable.sort((a, b) => b.data.generatedAt - a.data.generatedAt)[0] ?? null
  );
}
export function nextSnapshotName(previousName) {
  return previousName === 'airmap-snapshot-a.json.gz'
    ? 'airmap-snapshot-b.json.gz'
    : 'airmap-snapshot-a.json.gz';
}
