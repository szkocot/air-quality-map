import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseReadings,
  stationFromPoint,
  pointPage,
} from '../server/providers/inpost.mjs';
import { Store } from '../server/store.mjs';

test('parses genuine InPost readings without turning missing or malformed fields into zero', () => {
  assert.deepEqual(
    parseReadings({
      air_sensors: [
        'PM25:4.0312:16.1',
        'PM10:0:0',
        'TEMPERATURE:-5.5:',
        'HUMIDITY:63.6:',
        'PM1::',
        'PRESSURE:NaN:',
        'NO2:-2:',
        'O3:Infinity:',
      ],
    }),
    { pm25: 4.0312, pm10: 0, temperature: -5.5, humidity: 63.6 },
  );
  assert.throws(() => parseReadings({ message: 'unavailable' }));
  assert.throws(() => parseReadings({ air_sensors: ['PM25:bad:'] }));
});
test('catalog retains only sensors with valid coordinates and builds public page URL', () => {
  const p = {
    name: 'ABC01M',
    air_index_level: 'GOOD',
    location: { latitude: 52, longitude: 21 },
    address_details: {
      city: 'Łódź',
      street: 'Żółta',
      province: 'łódzkie',
      building_number: '1',
    },
  };
  const s = stationFromPoint(p);
  assert.equal(s.id, 'inpost:ABC01M');
  assert.equal(
    pointPage(s),
    'https://inpost.pl/paczkomat-lodz-abc01m-zolta-paczkomaty-lodzkie',
  );
  assert.equal(stationFromPoint({ ...p, air_index_level: null }), null);
  assert.equal(
    stationFromPoint({ ...p, location: { latitude: null, longitude: 21 } }),
    null,
  );
});
test('history persists observations in order, retains 7 days, and does not invent sampling times', () => {
  const db = new Store(':memory:');
  const now = Date.UTC(2026, 8, 12, 12);
  db.upsertStation({
    id: 'inpost:X',
    name: 'X',
    provider: 'inpost',
    lat: 52,
    lon: 21,
  });
  db.saveReading('inpost:X', { pm25: 10 }, now - 8 * 86400000);
  db.saveReading('inpost:X', { pm25: 20 }, now - 3600000);
  db.saveReading('inpost:X', { pm25: 0 }, now);
  db.saveReading('inpost:X', { pm25: 0 }, now);
  db.prune(now);
  assert.deepEqual(
    db.history('inpost:X', now - 7 * 86400000).map((x) => x.values.pm25),
    [20, 0],
  );
  const s = db.stations(now)[0];
  assert.equal(s.values.pm25, 0);
  assert.equal(s.fetchedAt, now);
  assert.equal(s.measuredAt, null);
  assert.equal(s.stale, false);
  assert.equal(db.stations(now + 3600001)[0].stale, true);
  db.upsertStation({
    id: 'inpost:X',
    name: 'X updated',
    provider: 'inpost',
    lat: 52,
    lon: 21,
  });
  assert.equal(db.stations(now)[0].values.pm25, 0);
  db.close();
});
test('failed fetch keeps last reading and schedules retry without pretending it is fresh', () => {
  const db = new Store(':memory:');
  db.upsertStation({
    id: 'inpost:Y',
    name: 'Y',
    provider: 'inpost',
    lat: 52,
    lon: 21,
  });
  db.saveReading('inpost:Y', { pm25: 12 }, 100);
  db.fail('inpost:Y', 5000, 'upstream_error');
  const s = db.stations(1000)[0];
  assert.equal(s.fetchedAt, 100);
  assert.equal(s.values.pm25, 12);
  assert.equal(db.due(2000).length, 0);
  assert.equal(db.due(6000).length, 1);
  db.close();
});
test('already observed sensors refresh before new sensor discovery can starve them', () => {
  const db = new Store(':memory:');
  db.upsertStation({ id: 'inpost:NEW', provider: 'inpost' });
  db.upsertStation({ id: 'inpost:OLD', provider: 'inpost' });
  db.saveReading('inpost:OLD', { pm25: 5 }, 100, 100);
  assert.equal(db.due(500, 1)[0].id, 'inpost:OLD');
  db.close();
});
