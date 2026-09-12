# Air quality implementation plan

**Goal:** Deliver a bilingual self-hosted map with real observations and seven-day history.
**Architecture:** React map queries Node API backed by SQLite. Isolated provider collectors populate it.
**Tech stack:** React, TypeScript, Vite, MapLibre, Node 24 SQLite, Docker Compose.

- [x] Write failing behavior tests in tests/data.test.mjs for parsing, retention,
  stale handling and history ordering. Run `node --test tests/*.test.mjs`.
- [x] Implement server/providers/inpost.mjs, server/store.mjs, server/collector.mjs
  and server/index.mjs. Use a public catalog, cached point IDs, and bounded polling.
  Run the tests again; require all assertions to pass.
- [x] Build src/App.tsx, src/Map.tsx, src/i18n.ts, src/styles.css and src/types.ts.
  Separate map lifecycle, bilingual copy, and state. Include loading and error states.
- [x] Add Dockerfile, compose.yaml, .dockerignore and README.md. Use one Node
  process and persistent /data volume. Keep secrets and local data out of Git.
- [x] Run `npm run build`, `npm run typecheck`, `npm test`, live API smoke checks,
  and Playwright checks at desktop and phone sizes, including language persistence,
  source filters, heatmap toggle, search, station details, and empty history.
- [x] Build Docker image and verify health endpoint if the Docker daemon is available.
  Review changes, record evidence and outstanding Allegro limitation in README.

Validation on 2026-09-12: five Node behavior tests pass; typecheck, lint and
production build pass. Playwright passes against the Docker container for desktop,
mobile, language persistence, live station details, search, provider filtering and
heatmap/metric controls. Docker health is healthy. npm reports zero vulnerabilities.
Live Allegro integration remains blocked by unavailable/unverified source access.
