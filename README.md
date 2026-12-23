# AirMap

A standalone air-quality map for Poland, with English and Polish interfaces,
current particulate readings, a heatmap, and seven days of locally collected
history. The public frontend and scheduled collector run on GitHub. Local
Node.js 24+ and Docker remain optional for self-hosting; no Home Assistant account required.

**Provider status:** InPost works with live data. Allegro One is shown as unavailable:
its public map blocks automated access from the development environment, and no
working sensor API has been verified. The app does not fabricate Allegro readings.

![AirMap running with real InPost readings and a heatmap of Poland](docs/images/airmap-desktop.png)

<details>
<summary>Mobile station details</summary>

<img src="docs/images/airmap-mobile.png" alt="AirMap station details and collected history on a phone" width="300" />

</details>

Screenshots show the running app with real readings during initial collection.
Coverage grows as the collector discovers and polls more sensor endpoints.

## GitHub Pages

Public frontend: **https://szkocot.github.io/air-quality-map/**

GitHub Actions builds and publishes the frontend on each push to `main`
and on manual dispatch. The same workflow now collects public InPost data
on a 15-minute schedule. No separate server, Docker, credentials outside the
repository, or always-on laptop is required.

The new public Points `/air-sensors` endpoint was verified from a GitHub-hosted
runner. The collector refreshes the sensor-equipped locker catalog daily and
polls at most 500 stations per scheduled run, sequentially with at least one
second between requests. The first run collects up to 60 readings; each round
rotates through the least-recently checked stations, so initial coverage grows
gradually. With roughly 4,000 stations, a complete pass takes about two hours
(and can take longer if GitHub delays scheduled runs or the provider is slow).
A 15-minute workflow schedule is **not** a 15-minute refresh guarantee for
each station. Old readings stay gray and leave the heatmap after one hour.

The collector retains the real source measurement interval and retrieval time;
the same measurement interval is not added to history twice. The project keeps
two alternating compressed JSON assets in a dedicated `airmap-data` prerelease
instead of writing measurement files to Git history. The data remains public
and is not relicensed under the project's MIT license. The browser only reads
static JSON, including station history, and never needs the InPost API.

If InPost responds with an access denial (401/403) or rate limit (429), the
collector stops the round immediately and publishes a pause marker, preserving
the last valid snapshot. Subsequent scheduled runs make no InPost requests.
Resume only after the provider's restriction is resolved; remove the
`airmap-paused.txt` asset from the dedicated prerelease and manually dispatch
the workflow. Other collection failures keep the existing Pages deployment.
No alternate endpoints, proxies or retries are used to bypass access controls.

To test a local Pages build without live measurements:

```sh
npm ci
npm run build:pages
npm run prepare:pages
npx vite preview --mode pages
```

Open the preview at `/air-quality-map/`. To preview a real snapshot pass its
path to `npm run prepare:pages -- /path/to/airmap-snapshot.json.gz`.
The original local SQLite collector and its export command remain available
for optional self-hosting (see below); do not run a separate publisher in
parallel with the GitHub-hosted collector.

## Run locally with Docker (optional)

```sh
docker compose up -d --build
```

Open **http://localhost:8080**. The SQLite database lives in the
`air-quality-data` named volume and survives container replacement. History starts
when the collector runs; there is no backfilled archive. Leave the container running
to collect seven days. First startup discovers the national catalog progressively;
numeric coverage builds over time as individual endpoints are resolved.

```sh
docker compose logs -f
docker compose stop
docker compose start
```

For LAN access, explicitly set the bind address:

```sh
AIRMAP_BIND=0.0.0.0 AIRMAP_PORT=8080 docker compose up -d
```

## Using the map

- Use EN / PL to switch language; your choice is remembered in your browser.
- Search by city, street or locker code. The list otherwise follows the map view.
- Choose PM2.5 or PM10, and Heatmap or Stations. Click a station for details and history.
- The heatmap shows **relative intensity weighted by readings and station density**.
  Its colors are not an interpolated concentration forecast or a regulatory AQI.
- Exact station readings use µg/m³. Gray markers indicate missing or old readings.
  The heatmap excludes readings retrieved more than one hour ago.
- The GitHub collector uses the source measurement interval and separately shows
  retrieval time. The legacy local collector does not provide a measured interval.
- Missing values stay missing. History includes actual retrieval observations;
  gaps longer than an hour are not joined by a trend line.

## Collection and configuration

The backend discovers sensor-equipped lockers through the public ShipX catalog,
resolves their public webpage endpoint IDs, and caches both in SQLite. Two bounded
workers fetch numeric readings independently of page visits. Each request has a
15-second timeout. Failed stations back off exponentially, while HTTP 403/429
pauses polling for a minute. HTTP 404 invalidates cached endpoint IDs for rediscovery.
Catalog discovery runs daily and resumes from its last completed page after restart.

| Variable | Default | Purpose |
| --- | --- | --- |
| `AIRMAP_PORT` | `8080` | Docker host port |
| `AIRMAP_BIND` | `127.0.0.1` | Docker host interface |
| `POLL_INTERVAL_MS` | `900000` | Per-station target refresh; minimum 5 minutes |
| `REQUEST_DELAY_MS` | `500` | Delay per worker between requests; minimum 250 ms |
| `DB_PATH` | `data/air-quality.sqlite` | Native Node database; Docker uses `/data/air-quality.sqlite` |
| `HOST` / `PORT` | `127.0.0.1` / `3001` | Native API listen address; Docker uses `0.0.0.0:3000` |
| `COLLECTOR_ENABLED` | `true` | Set `false` for offline tests or serving an existing snapshot |

Refresh is a target, not a promise: thousands of sensors and upstream response
times can make a complete cycle longer. Existing readings receive refresh priority
over discovering new numeric endpoints. Actual retrieval age remains visible.

## Development and checks

Node 24 or later:

```sh
npm ci
npm run dev
```

The frontend runs at http://127.0.0.1:5173 and proxies `/api` to port 3001.

```sh
npm test
npm run typecheck
npm run lint
npm run build
npx playwright install chromium
node scripts/check-ui.mjs
```

Browser checks use the running app and real InPost data, including reference
station AJE01BAPP. Use `APP_URL=http://127.0.0.1:8080` to test Docker instead.
`PLAYWRIGHT_EXECUTABLE_PATH` optionally selects an already installed Chromium.
Screenshots are written to ignored `outputs/`. Unit tests use isolated in-memory
databases and do not contact providers.

The runtime image contains only Node, built frontend assets and backend code;
frontend build tools are excluded. SQLite is provided by Node itself.

## API

- `GET /api/health` — process health.
- `GET /api/stations` — stations, latest observations, freshness, provider status.
- `GET /api/stations/inpost%3AAJE01BAPP/history` — last seven days, chronological order.

## Sources and credits

- Public InPost sensor measurements and parcel locker metadata: [InPost](https://inpost.pl/). Measurements remain subject to the source’s terms.
- InPost endpoint and parsing approach adapted from
  [CyberDeer/InPost-Air](https://github.com/CyberDeer/InPost-Air), MIT licensed.
  See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Map rendering: [MapLibre GL JS](https://maplibre.org/).
- Basemap: [OpenFreeMap](https://openfreemap.org/), OpenMapTiles and OpenStreetMap
  contributors. Basemap tiles require internet access; no API key is needed.
- Typography: DM Sans and Manrope, with local sans-serif fallbacks.
- [Allegro API discussion](https://spolecznosc.allegro.pl/t5/ekogadka/czujniki-jako%C5%9Bci-powietrza-allegro-one-box-api/td-p/1043933).

## License

The project's original code is licensed under the [MIT License](LICENSE). Third-party code and data remain subject to their respective licenses and attribution requirements; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and Sources and credits above.
