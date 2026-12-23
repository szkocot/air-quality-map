import { DatabaseSync } from 'node:sqlite';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';

const WEEK = 7 * 86400000;
const MAX_SIZE = 250 * 1024 * 1024;
const ID = /^inpost:[A-Za-z0-9_-]+$/;
const keys = [
  'pm1',
  'pm25',
  'pm4',
  'pm10',
  'temperature',
  'humidity',
  'pressure',
  'no2',
  'o3',
];
const timestamp = (v) => Number.isSafeInteger(v) && v > 0;
const validValues = (v) =>
  Object.fromEntries(
    keys.flatMap((k) => {
      const x = v?.[k];
      return Number.isFinite(x) &&
        (k === 'temperature' || x >= 0) &&
        (k !== 'humidity' || x <= 100)
        ? [[k, x]]
        : [];
    }),
  );
function measurementWindow(s, now) {
  return timestamp(s.measuredFrom) &&
    timestamp(s.measuredTo) &&
    s.measuredFrom <= s.measuredTo &&
    s.measuredTo <= now + 5 * 60000
    ? { measuredFrom: s.measuredFrom, measuredTo: s.measuredTo }
    : {};
}
function cleanStation(s, now) {
  if (
    !ID.test(s?.id) ||
    s.provider !== 'inpost' ||
    !Number.isFinite(s.lat) ||
    !Number.isFinite(s.lon) ||
    Math.abs(s.lat) > 90 ||
    Math.abs(s.lon) > 180
  ) {
    throw new Error('Invalid public station');
  }
  const fetchedAt =
    timestamp(s.fetchedAt) && s.fetchedAt <= now ? s.fetchedAt : null;
  const station = {
    id: s.id,
    name: String(s.name || s.id.slice(7)),
    provider: 'inpost',
    lat: s.lat,
    lon: s.lon,
  };
  for (const k of ['city', 'address', 'street', 'province', 'sourceLevel']) {
    if (typeof s[k] === 'string') station[k] = s[k];
  }
  const window = measurementWindow(s, now);
  return {
    ...station,
    ...window,
    ...(timestamp(s.checkedAt) && s.checkedAt <= now
      ? { checkedAt: s.checkedAt }
      : {}),
    values: fetchedAt ? validValues(s.values) : {},
    fetchedAt,
    measuredAt: null,
    stale:
      !fetchedAt ||
      now - Math.min(fetchedAt, window.measuredTo ?? fetchedAt) > 3600000,
    error:
      s.error === 'no_data' || s.error === 'upstream_error' ? s.error : null,
  };
}
function sanitize(snapshot) {
  if (
    snapshot?.version !== 1 ||
    !timestamp(snapshot.generatedAt) ||
    !Array.isArray(snapshot.stations) ||
    !snapshot.stations.length ||
    !snapshot.history ||
    typeof snapshot.history !== 'object'
  )
    throw new Error('Invalid or empty snapshot');
  const generatedAt = snapshot.generatedAt;
  const stations = snapshot.stations.map((s) => cleanStation(s, generatedAt));
  if (new Set(stations.map((s) => s.id)).size !== stations.length)
    throw new Error('Duplicate station');
  const history = Object.fromEntries(
    stations.map((s) => {
      const obs = snapshot.history[s.id];
      if (!Array.isArray(obs)) throw new Error('Missing station history');
      return [
        s.id,
        obs
          .filter(
            (o) =>
              timestamp(o?.fetchedAt) &&
              o.fetchedAt >= generatedAt - WEEK &&
              o.fetchedAt <= generatedAt,
          )
          .map((o) => ({
            fetchedAt: o.fetchedAt,
            values: validValues(o.values),
            ...measurementWindow(o, generatedAt),
          }))
          .filter((o) => Object.keys(o.values).length > 0)
          .sort((a, b) => a.fetchedAt - b.fetchedAt),
      ];
    }),
  );
  const lastSuccess =
    stations.reduce((last, s) => Math.max(last, s.fetchedAt || 0), 0) || null;
  if (!lastSuccess) throw new Error('Snapshot has no genuine observations');
  return {
    version: 1,
    generatedAt,
    ...(timestamp(snapshot.catalogAt) && snapshot.catalogAt <= generatedAt
      ? { catalogAt: snapshot.catalogAt }
      : {}),
    stations,
    history,
    providers: {
      inpost: { state: 'snapshot', lastSuccess },
      allegro: { state: 'unavailable', reason: 'source_unverified' },
    },
  };
}

export function exportSnapshot(dbPath, now = Date.now()) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    db.exec('BEGIN');
    const stations = db
      .prepare('SELECT data,latest,fetched_at,error FROM stations ORDER BY id')
      .all()
      .map((row) => ({
        ...JSON.parse(row.data),
        values: row.latest ? JSON.parse(row.latest) : {},
        fetchedAt: row.fetched_at,
        error: row.error,
      }));
    const history = Object.fromEntries(stations.map((s) => [s.id, []]));
    for (const row of db
      .prepare(
        'SELECT station_id,fetched_at,data FROM readings WHERE fetched_at>=? AND fetched_at<=? ORDER BY station_id,fetched_at',
      )
      .iterate(now - WEEK, now)) {
      if (Object.hasOwn(history, row.station_id))
        history[row.station_id].push({
          fetchedAt: row.fetched_at,
          values: JSON.parse(row.data),
        });
    }
    const result = sanitize({
      version: 1,
      generatedAt: now,
      stations,
      history,
    });
    db.exec('COMMIT');
    return result;
  } finally {
    db.close();
  }
}

export async function saveSnapshot(snapshot, path) {
  const data = Buffer.from(JSON.stringify(sanitize(snapshot)));
  if (data.length > MAX_SIZE) throw new Error('Snapshot exceeds size limit');
  await mkdir(dirname(path), { recursive: true });
  const tmp = path + '.tmp';
  await writeFile(tmp, gzipSync(data));
  await rename(tmp, path);
}
export async function loadSnapshot(path) {
  const compressed = await readFile(path);
  if (compressed.length > MAX_SIZE)
    throw new Error('Compressed snapshot exceeds size limit');
  return sanitize(
    JSON.parse(
      gunzipSync(compressed, { maxOutputLength: MAX_SIZE }).toString('utf8'),
    ),
  );
}
export async function writePagesData(snapshot, dir, paused = false) {
  const safe = snapshot === null ? null : sanitize(snapshot);
  const stations = safe?.stations ?? [];
  const providers = safe?.providers ?? {
    inpost: { state: 'awaiting_snapshot' },
    allegro: { state: 'unavailable', reason: 'source_unverified' },
  };
  if (paused) providers.inpost = { ...providers.inpost, state: 'paused' };
  const generatedAt = safe?.generatedAt ?? 0;
  await mkdir(join(dir, 'history'), { recursive: true });
  for (const station of stations) {
    await writeFile(
      join(dir, 'history', station.id.replace(':', '-') + '.json'),
      JSON.stringify({
        observations: safe.history[station.id],
        retentionDays: 7,
      }),
    );
  }
  await writeFile(
    join(dir, 'stations.json'),
    JSON.stringify({ stations, providers, generatedAt }),
  );
}
