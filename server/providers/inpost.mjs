const fields = {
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

export function parseReadings(payload) {
  if (!Array.isArray(payload?.air_sensors))
    throw new Error('Invalid sensor response');
  const values = {};
  for (const line of payload.air_sensors) {
    if (typeof line !== 'string') continue;
    const [field, raw] = line.split(':');
    const key = fields[field];
    if (!key || !raw?.trim()) continue;
    const value = Number(raw);
    if (!Number.isFinite(value) || (key !== 'temperature' && value < 0))
      continue;
    if (key === 'humidity' && value > 100) continue;
    values[key] = value;
  }
  if (!Object.keys(values).length) throw new Error('No valid measurements');
  return values;
}

export function stationFromPoint(point) {
  const lat = point?.location?.latitude,
    lon = point?.location?.longitude;
  if (
    !point?.air_index_level ||
    !point.name ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  )
    return null;
  const address = point.address_details || {};
  return {
    id: `inpost:${point.name}`,
    name: point.name,
    provider: 'inpost',
    lat,
    lon,
    city: address.city || '',
    street: address.street || '',
    province: address.province || '',
    address: [address.street, address.building_number]
      .filter(Boolean)
      .join(' '),
    sourceLevel: point.air_index_level,
  };
}

function slug(value) {
  return value
    .toLowerCase()
    .replaceAll('ł', 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
export function pointPage(station) {
  return `https://inpost.pl/${slug(`paczkomat-${station.city}-${station.name}-${station.street}-paczkomaty-${station.province}`)}`;
}

export async function request(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(15000),
    headers: {
      'User-Agent': 'AirMap/0.1 (self-hosted air quality viewer)',
      ...options.headers,
    },
  });
  if (!response.ok) {
    const error = new Error(`InPost HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response;
}
export async function catalogPage(page) {
  const data = await (
    await request(
      `https://api-shipx-pl.easypack24.net/v1/points?per_page=500&page=${page}`,
    )
  ).json();
  if (
    !Array.isArray(data.items) ||
    !Number.isInteger(data.total_pages) ||
    data.total_pages < 1 ||
    data.total_pages > 1000
  )
    throw new Error('Invalid catalog');
  return {
    stations: data.items.map(stationFromPoint).filter(Boolean),
    pages: data.total_pages,
  };
}
export async function resolvePointId(station) {
  const html = await (await request(pointPage(station))).text();
  const match = html.match(
    /data-shipx-url=["']\/shipx-point-data\/(\d+)\/[^/]+\/air_index_level["']/,
  );
  if (!match) throw new Error('Sensor endpoint not found');
  return match[1];
}
export async function fetchReading(station, pointId) {
  const data = await (
    await request(
      `https://inpost.pl/shipx-point-data/${encodeURIComponent(pointId)}/${encodeURIComponent(station.name)}/air_index_level`,
      {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      },
    )
  ).json();
  return parseReadings(data);
}
