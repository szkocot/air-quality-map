import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

const API = 'https://api-pl-points.easypack24.net/v1/points';
const ID = /^[A-Za-z0-9_-]+$/;
const keys = {
  PM1: 'pm1',
  PM25: 'pm25',
  PM4: 'pm4',
  PM10: 'pm10',
  TEMPERATURE: 'temperature',
  HUMIDITY: 'humidity',
  PRESSURE: 'pressure',
  NO2: 'no2',
  O3: 'o3',
};
const WEEK = 7 * 86400000;
export class AccessBlocked extends Error {
  constructor(status) {
    super('InPost access paused after HTTP ' + status);
    this.status = status;
  }
}
async function getJson(url, maxBytes) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'AirMap/0.1 (public air quality viewer)' },
    signal: AbortSignal.timeout(20000),
    redirect: 'error',
  });
  if (res.status === 403 || res.status === 429 || res.status === 401) {
    await res.body?.cancel();
    throw new AccessBlocked(res.status);
  }
  if (!res.ok) {
    await res.body?.cancel();
    throw Object.assign(new Error('InPost HTTP ' + res.status), {
      status: res.status,
    });
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of res.body) {
    total += chunk.length;
    if (total > maxBytes)
      throw new Error('Public API response exceeds size limit');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export async function fetchCatalog() {
  const p = await getJson(
    API +
      '?type=parcel_locker_only&fields=name,location,address_details,air_index_level&per_page=50000',
    15 * 1024 * 1024,
  );
  if (
    !Array.isArray(p.items) ||
    p.total_pages !== 1 ||
    p.count !== p.items.length ||
    !p.items.length
  )
    throw new Error('Incomplete public catalog');
  return p.items;
}
export async function fetchPublicReading(name) {
  if (!ID.test(name)) throw new Error('Invalid public station ID');
  return getJson(
    API + '/' + encodeURIComponent(name) + '/air-sensors',
    1024 * 1024,
  );
}
export function parsePublicReading(payload, now = Date.now()) {
  const w = payload?.current;
  const measuredFrom = Date.parse(w?.fromDateTime),
    measuredTo = Date.parse(w?.tillDateTime);
  if (
    !Number.isFinite(measuredFrom) ||
    !Number.isFinite(measuredTo) ||
    measuredFrom <= 0 ||
    measuredTo < measuredFrom ||
    measuredTo > now + 5 * 60000 ||
    !Array.isArray(w?.values)
  )
    throw new Error('Invalid measurement window');
  const values = {};
  for (const entry of w.values) {
    const key = keys[entry?.name];
    const v = entry?.value;
    if (
      !key ||
      !Number.isFinite(v) ||
      (key !== 'temperature' && v < 0) ||
      (key === 'humidity' && v > 100)
    )
      continue;
    values[key] = v;
  }
  if (!Number.isFinite(values.pm25) && !Number.isFinite(values.pm10))
    throw new Error('No numeric particulate measurements');
  return { values, measuredFrom, measuredTo };
}
function catalogStation(p) {
  const lat = p?.location?.latitude,
    lon = p?.location?.longitude;
  if (
    p?.air_index_level == null ||
    !ID.test(p?.name || '') ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  )
    return null;
  const a = p.address_details || {};
  return {
    id: 'inpost:' + p.name,
    name: p.name,
    provider: 'inpost',
    lat,
    lon,
    city: a.city || '',
    address: [a.street, a.building_number].filter(Boolean).join(' '),
    street: a.street || '',
    province: a.province || '',
    sourceLevel: String(p.air_index_level),
  };
}
const order = (id) => createHash('sha256').update(id).digest('hex');
export async function collectRound(
  previous,
  {
    limit = 500,
    clock = Date.now,
    delay = () => sleep(1000),
    catalog = fetchCatalog,
    reading = fetchPublicReading,
    maxDurationMs = 10 * 60000,
  } = {},
) {
  const started = clock();
  const old = new Map((previous?.stations || []).map((s) => [s.id, s]));
  let catalogAt = previous?.catalogAt || 0;
  let stations = structuredClone(previous?.stations || []);
  if (!stations.length || started - catalogAt >= 86400000) {
    const p = (await catalog()).map(catalogStation).filter(Boolean);
    if (
      !p.length ||
      new Set(p.map((s) => s.id)).size !== p.length ||
      (old.size > 0 && p.length < old.size * 0.8)
    )
      throw new Error(
        'Empty, duplicate or unexpectedly incomplete sensor catalog',
      );
    stations = p.map((s) => ({
      ...old.get(s.id),
      ...s,
      values: old.get(s.id)?.values || {},
      fetchedAt: old.get(s.id)?.fetchedAt ?? null,
    }));
    catalogAt = clock();
  }
  const history = Object.fromEntries(
    stations.map((s) => [
      s.id,
      structuredClone(previous?.history?.[s.id] || []),
    ]),
  );
  const targets = stations
    .map((s) => ({ s, order: order(s.id) }))
    .sort(
      (a, b) =>
        (a.s.checkedAt || 0) - (b.s.checkedAt || 0) ||
        a.order.localeCompare(b.order),
    )
    .slice(0, Math.max(1, Math.min(500, limit)));
  let success = 0,
    failures = 0,
    consecutive = 0;
  for (const { s } of targets) {
    if (clock() - started >= maxDurationMs) break;
    await delay();
    try {
      const payload = await reading(s.name);
      const fetchedAt = clock();
      const parsed = parsePublicReading(payload, fetchedAt);
      s.checkedAt = fetchedAt;
      if (!s.measuredTo || parsed.measuredTo >= s.measuredTo) {
        const { values, measuredFrom, measuredTo } = parsed;
        Object.assign(s, {
          values,
          measuredFrom,
          measuredTo,
          fetchedAt,
          error: null,
        });
        if (
          !history[s.id].some(
            (o) =>
              o.measuredFrom === measuredFrom && o.measuredTo === measuredTo,
          )
        )
          history[s.id].push({ fetchedAt, values, measuredFrom, measuredTo });
      }
      success++;
      consecutive = 0;
    } catch (error) {
      if (error instanceof AccessBlocked) throw error;
      s.checkedAt = clock();
      s.error = error.status === 404 ? 'no_data' : 'upstream_error';
      failures++;
      if (error.status === 404) consecutive = 0;
      else if (++consecutive >= 3)
        throw new Error(
          'Three consecutive upstream errors; retaining the previous snapshot',
        );
    }
  }
  if (!success)
    throw new Error(
      'No successfully retrieved readings; retaining previous snapshot',
    );
  const generatedAt = clock();
  for (const s of stations)
    history[s.id] = history[s.id].filter(
      (o) => o.fetchedAt >= generatedAt - WEEK,
    );
  return {
    version: 1,
    generatedAt,
    catalogAt,
    stations,
    history,
    collection: { attempted: success + failures, success, failures },
  };
}
