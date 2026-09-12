import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { resolve, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from './store.mjs';
import { startCollector } from './collector.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../dist');
const dbPath = process.env.DB_PATH || resolve('data/air-quality.sqlite');
await mkdir(dirname(dbPath), { recursive: true });
const store = new Store(dbPath);
const collector =
  process.env.COLLECTOR_ENABLED === 'false'
    ? {
        status: {
          inpost: { state: 'disabled' },
          allegro: { state: 'unavailable', reason: 'source_unverified' },
        },
        stop: async () => {},
      }
    : startCollector(store);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
};
function json(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}
const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return json(res, 405, { error: 'method_not_allowed' });
    }
    if (url.pathname === '/api/health') return json(res, 200, { ok: true });
    if (url.pathname === '/api/stations')
      return json(res, 200, {
        stations: store.stations(),
        providers: collector.status,
        generatedAt: Date.now(),
      });
    const match = url.pathname.match(/^\/api\/stations\/([^/]+)\/history$/);
    if (match) {
      const id = decodeURIComponent(match[1]);
      if (!store.has(id)) return json(res, 404, { error: 'station_not_found' });
      return json(res, 200, {
        observations: store.history(id, Date.now() - 7 * 86400000),
        retentionDays: 7,
      });
    }
    if (url.pathname.startsWith('/api/'))
      return json(res, 404, { error: 'not_found' });
    let path = resolve(root, '.' + decodeURIComponent(url.pathname));
    if (path !== root && !path.startsWith(root + sep))
      return json(res, 400, { error: 'invalid_path' });
    if (url.pathname === '/' || !extname(path))
      path = resolve(root, 'index.html');
    try {
      if (!(await stat(path)).isFile())
        return json(res, 404, { error: 'not_found' });
    } catch {
      return json(res, 404, { error: 'not_found' });
    }
    const body = await readFile(path);
    res.writeHead(200, {
      'Content-Type': types[extname(path)] || 'application/octet-stream',
      'Cache-Control': url.pathname.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch (e) {
    console.error(e.message);
    json(res, 500, { error: 'internal_error' });
  }
});
const port = Number(process.env.PORT) || 3001;
server.listen(port, process.env.HOST || '127.0.0.1', () =>
  console.log(`AirMap API: http://${process.env.HOST || '127.0.0.1'}:${port}`),
);
async function shutdown() {
  server.close();
  await collector.stop();
  store.close();
  process.exit(0);
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
