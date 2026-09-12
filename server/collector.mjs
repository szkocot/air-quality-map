import { setTimeout as sleep } from 'node:timers/promises';
import {
  catalogPage,
  resolvePointId,
  fetchReading,
  request,
  stationFromPoint,
} from './providers/inpost.mjs';

export function startCollector(store) {
  let stopped = false,
    pauseUntil = 0;
  const status = {
    inpost: {
      state: 'starting',
      catalogPages: 0,
      lastSuccess: store.getMeta('lastSuccess'),
      error: null,
    },
    allegro: { state: 'unavailable', reason: 'source_unverified' },
  };
  const interval = Math.max(
    300000,
    Number(process.env.POLL_INTERVAL_MS) || 900000,
  );
  const delay = Math.max(250, Number(process.env.REQUEST_DELAY_MS) || 500);
  const tasks = [];
  async function bootstrap() {
    // Public reference station gets a first real observation while the national catalog loads.
    if (!store.has('inpost:AJE01BAPP')) {
      try {
        const p = await (
          await request(
            'https://api-shipx-pl.easypack24.net/v1/points/AJE01BAPP',
          )
        ).json();
        const s = stationFromPoint(p);
        if (s) {
          store.upsertStation(s);
          store.setPointId(s.id, '56311');
        }
      } catch (e) {
        console.warn('Bootstrap:', e.message);
      }
    }
  }
  async function discover() {
    while (!stopped) {
      const last = store.getMeta('catalogCompletedAt') || 0;
      if (Date.now() - last < 86400000) {
        await sleep(1000);
        continue;
      }
      try {
        let pages = store.getMeta('catalogTotalPages') || 1;
        for (
          let page = store.getMeta('catalogNextPage') || 1;
          page <= pages && !stopped;
          page++
        ) {
          if (Date.now() < pauseUntil) {
            await sleep(1000);
            page--;
            continue;
          }
          const result = await catalogPage(page);
          pages = result.pages;
          for (const station of result.stations) store.upsertStation(station);
          store.setMeta('catalogNextPage', page + 1);
          store.setMeta('catalogTotalPages', pages);
          status.inpost.catalogPages = page;
          await sleep(delay);
        }
        if (!stopped) {
          store.setMeta('catalogCompletedAt', Date.now());
          store.setMeta('catalogNextPage', 1);
        }
      } catch (e) {
        status.inpost.error = e.message;
        console.warn('Catalog:', e.message);
        await sleep(30000);
      }
    }
  }
  async function worker() {
    while (!stopped) {
      if (Date.now() < pauseUntil) {
        await sleep(1000);
        continue;
      }
      const station = store.due(Date.now(), 1)[0];
      if (!station) {
        await sleep(1000);
        continue;
      }
      store.claim(station.id, Date.now() + 120000);
      try {
        let pointId = station.pointId;
        if (!pointId) {
          pointId = await resolvePointId(station);
          store.setPointId(station.id, pointId);
          await sleep(delay);
        }
        const values = await fetchReading(station, pointId);
        const now = Date.now();
        store.saveReading(station.id, values, now, interval);
        store.setMeta('lastSuccess', now);
        status.inpost.state = 'live';
        status.inpost.lastSuccess = now;
        status.inpost.error = null;
      } catch (e) {
        if (e.status === 404) store.setPointId(station.id, null);
        const backoff = Math.min(
          86400000,
          300000 * 2 ** Math.min(station.failures, 8),
        );
        store.fail(
          station.id,
          Date.now() + backoff,
          e.status === 404 ? 'no_data' : 'upstream_error',
        );
        if (e.status === 403 || e.status === 429) {
          pauseUntil = Date.now() + 60000;
          status.inpost.state = 'backoff';
        }
        status.inpost.error = e.message;
      }
      await sleep(delay);
    }
  }
  const pruneTimer = setInterval(() => store.prune(), 3600000);
  store.prune();
  tasks.push(
    (async () => {
      await bootstrap();
      if (!stopped) await Promise.all([discover(), worker(), worker()]);
    })(),
  );
  return {
    status,
    stop: async () => {
      stopped = true;
      clearInterval(pruneTimer);
      await Promise.allSettled(tasks);
    },
  };
}
