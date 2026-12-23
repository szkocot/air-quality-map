import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../server/store.mjs';
import {
  exportSnapshot,
  loadSnapshot,
  saveSnapshot,
  writePagesData,
} from '../server/snapshot.mjs';

test('exports only public station fields and 7 days of actual observations', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'airmap-test-'));
  const now = Date.UTC(2026, 11, 24);
  try {
    const db = new Store(join(temp, 'db.sqlite'));
    db.upsertStation({
      id: 'inpost:ABC01',
      name: 'ABC01',
      provider: 'inpost',
      city: 'Chorzów',
      lat: 50.3,
      lon: 18.9,
      private: 'do-not-publish',
    });
    db.saveReading('inpost:ABC01', { pm25: 1 }, now - 8 * 86400000);
    db.saveReading(
      'inpost:ABC01',
      { pm25: 0, humidity: 72, secret: 123 },
      now - 2 * 3600000,
    );
    db.setMeta('lastSuccess', now - 2 * 3600000);
    db.close();
    const snapshot = exportSnapshot(join(temp, 'db.sqlite'), now);
    assert.equal(snapshot.stations[0].stale, true);
    assert.equal(snapshot.stations[0].measuredAt, null);
    assert.equal(snapshot.stations[0].private, undefined);
    assert.deepEqual(snapshot.stations[0].values, { pm25: 0, humidity: 72 });
    assert.deepEqual(snapshot.history['inpost:ABC01'], [
      { fetchedAt: now - 2 * 3600000, values: { pm25: 0, humidity: 72 } },
    ]);
    await saveSnapshot(snapshot, join(temp, 'snapshot.json.gz'));
    assert.deepEqual(
      await loadSnapshot(join(temp, 'snapshot.json.gz')),
      snapshot,
    );
    await writePagesData(snapshot, join(temp, 'pages'));
    const feed = JSON.parse(
      await readFile(join(temp, 'pages', 'stations.json'), 'utf8'),
    );
    assert.equal(feed.stations[0].values.pm25, 0);
    assert.equal(feed.providers.allegro.state, 'unavailable');
    const history = JSON.parse(
      await readFile(
        join(temp, 'pages', 'history', 'inpost-ABC01.json'),
        'utf8',
      ),
    );
    assert.equal(history.retentionDays, 7);
    assert.equal(history.observations.length, 1);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('missing snapshot emits honest empty state and invalid station IDs are rejected', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'airmap-test-'));
  try {
    await writePagesData(null, temp);
    const feed = JSON.parse(
      await readFile(join(temp, 'stations.json'), 'utf8'),
    );
    assert.deepEqual(feed.stations, []);
    assert.equal(feed.providers.inpost.state, 'awaiting_snapshot');
    await assert.rejects(
      writePagesData(
        {
          version: 1,
          generatedAt: Date.now(),
          stations: [{ id: '../../evil' }],
          history: {},
        },
        temp,
      ),
    );
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
