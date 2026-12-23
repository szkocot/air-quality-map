import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collectRound,
  parsePublicReading,
  AccessBlocked,
} from '../server/public-collector.mjs';
const now = Date.UTC(2026, 11, 24, 0);
const points = [
  {
    name: 'A',
    location: { latitude: 50, longitude: 19 },
    air_index_level: 'GOOD',
    address_details: { city: 'Chorzów' },
  },
  {
    name: 'B',
    location: { latitude: 52, longitude: 21 },
    air_index_level: 'GOOD',
  },
];
const payload = {
  current: {
    fromDateTime: new Date(now - 3600000).toISOString(),
    tillDateTime: new Date(now - 60000).toISOString(),
    values: [
      { name: 'PM25', value: 0 },
      { name: 'PM10', value: 15 },
      { name: 'PM1', value: -1 },
      { name: 'TEMPERATURE', value: -4 },
    ],
  },
};
const deps = {
  clock: () => now,
  delay: async () => {},
  catalog: async () => points,
  reading: async () => payload,
};
test('new API preserves real zero, measurement window and filters invalid values', () => {
  assert.deepEqual(parsePublicReading(payload, now), {
    values: { pm25: 0, pm10: 15, temperature: -4 },
    measuredFrom: now - 3600000,
    measuredTo: now - 60000,
  });
  assert.throws(() =>
    parsePublicReading(
      { current: { ...payload.current, tillDateTime: 'bad' } },
      now,
    ),
  );
});
test('bounded rounds rotate fairly, keep history and do not duplicate measurement windows', async () => {
  const first = await collectRound(null, { ...deps, limit: 1 });
  assert.equal(first.stations.length, 2);
  assert.equal(first.stations.filter((s) => s.fetchedAt).length, 1);
  const second = await collectRound(first, {
    ...deps,
    clock: () => now + 1000,
    limit: 1,
  });
  assert.equal(second.stations.filter((s) => s.fetchedAt).length, 2);
  const third = await collectRound(second, {
    ...deps,
    clock: () => now + 2000,
    limit: 2,
  });
  assert.equal(
    Object.values(third.history).reduce((n, h) => n + h.length, 0),
    2,
  );
});
test('access denial stops the entire round without retry or modifying previous state', async () => {
  const before = await collectRound(null, { ...deps, limit: 1 });
  let calls = 0;
  const copy = JSON.stringify(before);
  await assert.rejects(
    collectRound(before, {
      ...deps,
      clock: () => now + 2000,
      limit: 2,
      reading: async () => {
        calls++;
        throw new AccessBlocked(429);
      },
    }),
    AccessBlocked,
  );
  assert.equal(calls, 1);
  assert.equal(JSON.stringify(before), copy);
});

test('snapshot persistence keeps rotation state and source measurement timestamps', async () => {
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { loadSnapshot, saveSnapshot } = await import('../server/snapshot.mjs');
  const dir = await mkdtemp(join(tmpdir(), 'airmap-public-'));
  try {
    const first = await collectRound(null, { ...deps, limit: 1 });
    await saveSnapshot(first, join(dir, 'a.json.gz'));
    const restored = await loadSnapshot(join(dir, 'a.json.gz'));
    assert.equal(restored.catalogAt, now);
    const sampled = restored.stations.find((s) => s.fetchedAt);
    assert.equal(sampled.checkedAt, now);
    assert.equal(sampled.measuredTo, now - 60000);
    assert.equal(restored.history[sampled.id][0].measuredFrom, now - 3600000);
    const second = await collectRound(restored, {
      ...deps,
      clock: () => now + 1000,
      limit: 1,
    });
    assert(second.stations.every((s) => s.fetchedAt));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
