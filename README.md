# Map App

A client-server app for drawing polygons and placing objects (markers and jeeps) on an interactive map. Everything is stored in MongoDB as GeoJSON and served through a REST API. Several browser tabs (or workstations) stay in sync by polling a cheap version check.

- **Client**: React 18, TypeScript, Vite, react-leaflet, TanStack Query
- **Server**: ASP.NET Core (.NET 8) REST API
- **Database**: MongoDB 7 in Docker (GeoJSON, `2dsphere` index)

Design decisions and their trade-offs are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Features

- Interactive Leaflet map with a live cursor coordinate readout.
- **Polygons**: draw by clicking vertices and closing the shape, optionally name, then save; delete one or delete all.
- **Objects**: place any number of Markers or Jeeps as drafts, then save them together.
- **Map Data** table listing every polygon and object with Object, Lat and Lon; selecting a row focuses the map and the other way around. Unsaved items are marked `Draft (Unsaved)`.
- Drafts are local and are never overwritten by background refreshes; saved data is shared by all clients.

## Prerequisites

- [Docker](https://www.docker.com/): all you need for mode A below, and MongoDB for mode B.
- Mode B only: [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0) and [Node.js 22](https://nodejs.org/) (with npm).

## Two ways to run it

### A. Everything in Docker (no .NET or Node needed)

Needs only Docker. This builds the API and the client images, starts MongoDB, the API and the client, and opens the app in your browser at <http://localhost:8080>.

```bash
# Windows (PowerShell)
./scripts/start.ps1

# macOS / Linux
./scripts/start.sh
```

Or by hand: `docker compose --profile app up --build -d`, then open <http://localhost:8080>. The API is on <http://localhost:5080> (no Swagger: the container runs in Production). Stop the app with `docker compose --profile app stop api web` (MongoDB keeps running), or remove everything with `docker compose --profile app down` (the data volume is kept).

To use a different MongoDB or database, copy `.env.example` to `.env` and set `MONGO_URI` and `MONGO_DB` (never commit credentials; `.env` is git-ignored). In mode B set the environment variables `MongoDb__ConnectionString` and `MongoDb__Database` instead (see Configuration).

Ports 5080 and 8080 must be free, and they are the same API port as in mode B, so run one mode at a time.

### B. Development: MongoDB in Docker, API and client on your machine

From the repository root, in three terminals.

```bash
# 1. MongoDB (port 27017, bound to localhost only)
docker compose up -d mongo

# 2. API on http://localhost:5080
dotnet run --project server/src/MapApp.Api

# 3. Client on http://localhost:5173
cd client
npm install
npm run dev
```

Open <http://localhost:5173>.

| What | URL |
|---|---|
| Client (Vite dev server) | <http://localhost:5173> |
| API | <http://localhost:5080> (routes under `/api`) |
| Swagger UI (Development environment only, which is what `dotnet run` uses) | <http://localhost:5080/swagger> |
| MongoDB | `mongodb://localhost:27017`, database `mapapp` |

Map tiles come from OpenStreetMap, so the browser needs internet access. If MongoDB is not reachable the API logs a critical message and exits; start the container first.

Troubleshooting:
- `npm run dev` refuses to start with "Port 5173 is already in use": the dev server is pinned to 5173 (`strictPort`) because the API's CORS policy allows exactly that origin. Free the port, or run the client on another port and start the API with `Cors__AllowedOrigins__0=http://localhost:<port>`.
- `docker compose up` reports that the container name `/mapapp-mongo` is already in use: a container from an earlier run exists. Start it with `docker start mapapp-mongo`, or remove it first with `docker rm -f mapapp-mongo`.

To stop: `Ctrl+C` in each terminal, and `docker compose down` for MongoDB (add `-v` to also delete the stored data).

## Configuration

Defaults work out of the box; override only when needed.

### Server (environment variables, .NET double-underscore syntax)

| Variable | Default | Meaning |
|---|---|---|
| `MongoDb__ConnectionString` | `mongodb://localhost:27017` | MongoDB connection string |
| `MongoDb__Database` | `mapapp` | Database name |
| `Cors__AllowedOrigins__0` | `http://localhost:5173` | The one origin allowed to call the API from a browser (add `__1`, `__2` for more). Exact origins only, no wildcard. |
| `Urls` | `http://localhost:5080` | Address Kestrel listens on |

The same keys live in `server/src/MapApp.Api/appsettings.json` (`MongoDb`, `Cors:AllowedOrigins`, `Urls`).

### Client (`client/.env`, see `client/.env.example`)

| Variable | Default | Meaning |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:5080` | API base URL |
| `VITE_POLL_INTERVAL_MS` | `10000` | How often the client checks for changes made elsewhere. Accepted range 500 ms to 5 minutes; anything else falls back to the default. |

### How sync works, and the production upgrade path

The client polls `GET /api/map` with `If-None-Match`. When nothing changed the server answers `304` straight from memory without touching MongoDB, so a short interval is cheap, and polling pauses while the tab is in the background; a request that is superseded is aborted. For a production deployment with many clients, replace polling with server push: Server-Sent Events (one-way, simple, proxy friendly) or WebSockets (if bidirectional messages are ever needed), where the server announces the new version and the client then refetches. That change only touches the transport; the version and the ETag stay as they are.

## API

All routes are under `/api`. Bodies are JSON (`Content-Type: application/json` required on POST). Coordinates on the wire are `[lat, lon]`. A single item is sent as an array of one; bulk requests (1 to 100 items) are atomic. Errors use RFC 7807 `application/problem+json`.

| Method and path | Body | Success | Errors |
|---|---|---|---|
| `GET /api/map` | none (optional `If-None-Match`) | `200` `MapDto` + `ETag`; `304` with no body when the ETag matches | `500` |
| `POST /api/polygons` | array of `CreatePolygonDto` (1..100) | `201` `CreatedPolygonsDto` + `ETag` | `400`, `413`, `415` |
| `DELETE /api/polygons/{id}` | none | `204` + new `ETag` | `404` |
| `DELETE /api/polygons` (delete all) | none | `204` + `ETag`; idempotent | none expected |
| `POST /api/objects` | array of `CreateObjectDto` (1..100) | `201` `CreatedObjectsDto` + `ETag` | `400`, `413`, `415` |
| `DELETE /api/objects/{id}` | none | `204` + new `ETag` | `404` |

Examples:

```jsonc
// POST /api/polygons
[{ "name": "Camp", "vertices": [[32.08, 34.78], [32.09, 34.80], [32.07, 34.81]] }]

// POST /api/objects
[{ "name": null, "symbolType": "jeep", "position": [31.77, 35.21] }]
```

Limits: latitude -90..90, longitude -180..180; polygons have 3..500 vertices and must not intersect themselves; names are at most 100 characters; `symbolType` is `"marker"` or `"jeep"`; request bodies are at most 2 MB.

## Tests

MongoDB must be running for the server integration tests and for e2e (`docker compose up -d mongo`). Integration tests use a throwaway database that is dropped afterwards.

```bash
# Server: everything / unit only / integration only
dotnet test server/MapApp.sln
dotnet test server/MapApp.sln --filter "FullyQualifiedName~MapApp.Tests.Unit"
dotnet test server/MapApp.sln --filter "FullyQualifiedName~MapApp.Tests.Integration"

# Client unit and component tests (Vitest), lint, type-check and build
cd client
npm test
npm run lint
npm run build

# End-to-end (Playwright, real API and real MongoDB, database mapapp_e2e)
npm run e2e
```

The e2e run starts its own API on port 5080 (so stop your dev API first) and its own Vite server on port 5199, and never touches the `mapapp` database. Playwright needs a Chromium: run `npx playwright install chromium` once, or point `E2E_CHROMIUM_PATH` at an installed Chrome or Chromium executable. Details in [client/e2e/README.md](client/e2e/README.md).

## Demo script

1. Open <http://localhost:5173>. Move the cursor over the map and watch the coordinate readout.
2. In the **Polygon** panel click **Add**, click three or more points on the map and click the first vertex to close the shape (**Undo** and **Cancel** are available while drawing). Optionally type a name, then **Save**. The polygon appears in the **Map Data** table and survives a page reload.
3. In the **Objects** panel choose **Marker** or **Jeep**, click **Add** and click on the map to place several objects. They are drafts (`Draft (Unsaved)` in the table) until you click **Save**.
4. In the table, click a row: the map moves to it and the feature is highlighted. Click a feature on the map: its row is highlighted.
5. Select a polygon and click **Delete**; select an object and click **Delete**. **Delete All** (polygons) asks for confirmation first.
6. Open a second tab at the same URL. Add something in one tab and it appears in the other within one poll interval. A half-drawn polygon in the second tab is not lost when the refresh arrives.
7. Stop the API: the Map Data panel shows a sync problem and keeps the data and drafts on screen; it recovers by itself when the API is back.

## Screenshots

**Map with a saved polygon, a marker and a jeep, and the Map Data table**

![Overview](docs/screenshots/01-overview.png)

**Polygon being drawn (draft state, amber)**

![Drawing a polygon](docs/screenshots/02-drawing-polygon.png)

**Delete All asks for confirmation**

![Delete All confirmation](docs/screenshots/03-delete-all-confirmation.png)

**Two tabs in sync: a jeep saved in the right tab appears in the left one within a poll interval**

![Two tabs in sync](docs/screenshots/04-two-tabs-sync.png)

**Swagger UI (`/swagger`, Development only)**

![Swagger UI](docs/screenshots/05-swagger.png)
