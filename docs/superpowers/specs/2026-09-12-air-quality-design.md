# Air quality map

Agreed scope: self-hosted Docker app; current InPost and Allegro One readings;
seven-day locally collected history; markers and heatmap; English and Polish.
GitHub Actions website deployment is a later stage.

## Experience

Map fills the working area. A compact floating panel provides station/city search,
provider filters, PM2.5/PM10 selection, and heatmap/markers controls. A station panel
shows concentrations, other available measurements, retrieval time and seven-day
chart. Desktop uses a side panel; phones use a bottom sheet. English and Polish
translations cover controls, errors, units, dates, legends, and accessibility labels.
Browser language selects the initial language; localStorage remembers a choice.

Heatmap visualizes relative particulate intensity, influenced by station density.
It is not an interpolated concentration surface. Label this explicitly and keep
exact concentrations on station markers. Never fabricate readings or history.
Exclude readings retrieved more than 60 minutes ago from the heatmap; retain
stale stations as gray markers. A source without a measurement timestamp displays
retrieval time, with upstream sampling time explicitly unknown.

## Architecture

React/TypeScript and MapLibre frontend, Node 24 HTTP API and SQLite collector.
One Docker image serves static assets and API; a named volume persists SQLite.
Provider adapters emit a shared station/reading model. Reads from the UI only
query the local database; they never trigger upstream requests. Background
discovery and bounded polling avoid one request per visitor.

InPost discovery reads paginated public ShipX points and keeps points having
air_index_level. Resolve each sensor's website ID from its public page, cache it,
then retrieve numeric measurements using the endpoint demonstrated by InPost-Air.
Discover catalog daily; collect continuously with per-station due times, bounded
concurrency, timeout, exponential backoff, and no overlapping polling loops.
Target 15-minute refresh; expose actual freshness because full-network polling
may take longer. Discovery progresses incrementally and survives restarts.
SQLite retains seven days of retrieved observations and prunes older records.

## Verified sources and limitations

- https://github.com/CyberDeer/InPost-Air/blob/main/custom_components/inpost_air/api.py
- https://api-shipx-pl.easypack24.net/v1/points?per_page=500&page=1
- Live numeric response verified for AJE01BAPP / 56311 on 2026-09-12.
- InPost response has no sampling timestamp; record fetchedAt, not measuredAt.
- Allegro public map returns an explicit browser block in Playwright here.
- No verified Allegro sensor integration found. Provider is reported unavailable,
  never replaced with invented data. Completing live Allegro support requires an
  accessible documented/public feed or an existing working integration reference.

## Validation

Node tests: parsing malformed values, zero/negative temperature, null handling,
retention, upserts, stale exclusion, history ordering and provider failures.
Build/typecheck; Playwright desktop/mobile/language/filter/station/heatmap checks.
Docker build and HTTP health check where Docker is available. Live InPost smoke
check separate from deterministic tests. No claim of complete dual-provider
support while the Allegro source remains unverified.
