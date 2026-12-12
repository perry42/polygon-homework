# End-to-end tests (Playwright)

Covers the six assignment acceptance criteria against the real API and a real MongoDB. Nothing is mocked.

## Prerequisites
- MongoDB reachable at `mongodb://localhost:27017` (`docker compose up -d mongo`).
- .NET 8 SDK, Node 22, `npm ci` in `client/`.
- A Chromium for Playwright (`npx playwright install chromium`), or point `E2E_CHROMIUM_PATH` at an installed `chrome.exe` / `chrome`.
- Port 5080 free (the suite starts its own API and refuses to run if something already answers there).

## Run
```
cd client
npm run e2e
```

The suite starts, then tears down:
- the API (`dotnet run --project server/src/MapApp.Api`) on 5080, with CORS for the e2e origin and database `mapapp_e2e` (dropped before and after; the real `mapapp` database is never touched);
- Vite on port 5199 (override with `E2E_WEB_PORT`) with `VITE_POLL_INTERVAL_MS=1000`.

Other overrides: `E2E_MONGO_URI`, `E2E_CHROMIUM_PATH`. OpenStreetMap tiles are blocked in the browser so runs are offline and deterministic. Failure traces and screenshots land in `e2e/.results/` (git-ignored); the API log is `e2e/.runtime/api.log`.

## Layout
| File | Criteria |
|---|---|
| `polygons.e2e.ts` | AC-1 map and drawing, AC-2 polygon Add/Save/Delete/Delete All |
| `objects-and-table.e2e.ts` | AC-3 Marker and Jeep, AC-4 Map Data table |
| `storage.e2e.ts` | AC-5 persistence, stored GeoJSON (read straight from MongoDB), 304, validation, 404 |
| `sync.e2e.ts` | AC-6 polling 304, draft survives a poll, selection cleared by another tab, server down and recovery |
| `layout.e2e.ts` | UX round: no document scroll at 1280x720 and 1920x1080, long names truncate |
