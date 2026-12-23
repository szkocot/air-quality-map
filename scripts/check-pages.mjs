import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const appUrl = process.env.APP_URL || 'http://127.0.0.1:4173/air-quality-map/';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined,
  headless: true,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({
    locale: 'en-US',
    viewport: { width: 1280, height: 800 },
  });
  const failures = [];
  const requestPaths = [];
  page.on('pageerror', (err) => failures.push(err.message));
  page.on('request', (req) => {
    if (req.url().startsWith(new URL(appUrl).origin))
      requestPaths.push(new URL(req.url()).pathname);
  });
  // This checks the actual built UI without depending on external basemap uptime.
  await page.route('https://tiles.openfreemap.org/styles/positron', (r) =>
    r.fulfill({
      json: {
        version: 8,
        sources: {},
        layers: [
          {
            id: 'background',
            type: 'background',
            paint: { 'background-color': '#ebefe9' },
          },
        ],
      },
    }),
  );
  await page.route('https://fonts.googleapis.com/**', (r) => r.abort());
  await page.goto(appUrl);
  await page
    .getByText('Waiting for the first published snapshot', { exact: true })
    .first()
    .waitFor();
  assert.equal(
    await page.getByRole('link', { name: 'AirMap' }).getAttribute('href'),
    '/air-quality-map/',
  );
  assert(requestPaths.includes('/air-quality-map/data/stations.json'));
  const now = Date.now();
  const station = {
    id: 'inpost:TEST01',
    name: 'TEST01',
    provider: 'inpost',
    city: 'Chorzów',
    address: 'Test fixture',
    lat: 50.3,
    lon: 18.9,
    values: { pm25: 12, pm10: 20 },
    fetchedAt: now,
    measuredAt: null,
    stale: false,
  };
  await page.route('**/data/stations.json', (r) =>
    r.fulfill({
      json: {
        stations: [station],
        generatedAt: now,
        providers: {
          inpost: { state: 'snapshot' },
          allegro: { state: 'unavailable' },
        },
      },
    }),
  );
  await page.route('**/data/history/inpost-TEST01.json', (r) =>
    r.fulfill({
      json: {
        observations: [
          { fetchedAt: now - 1800000, values: { pm25: 10 } },
          { fetchedAt: now, values: { pm25: 12 } },
        ],
        retentionDays: 7,
      },
    }),
  );
  await page.reload();
  await page.getByRole('button', { name: /Chorzów/ }).click();
  await page.getByRole('region', { name: 'Station details' }).waitFor();
  await page.getByText('7-day average', { exact: true }).waitFor();
  assert(
    requestPaths.includes('/air-quality-map/data/history/inpost-TEST01.json'),
  );
  assert(
    requestPaths.every((p) => p.startsWith('/air-quality-map/')),
    'unexpected root URL: ' + requestPaths.join(','),
  );
  assert.deepEqual(failures, []);
  console.log(
    'Pages browser check passed: subpath, empty state, snapshot, station, history.',
  );
} finally {
  await browser.close();
}
