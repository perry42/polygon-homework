# Map App

Draw polygons and place objects (markers and jeeps) on an interactive map. Everything is stored in MongoDB as GeoJSON behind a REST API, and several browser tabs stay in sync by polling a cheap version check.

![Overview](docs/screenshots/01-overview.png)

**Stack:** React 18, TypeScript, Vite, react-leaflet and TanStack Query on the client; ASP.NET Core (.NET 8) on the server; MongoDB 7 (GeoJSON, `2dsphere` index) in Docker.
Design decisions and their trade-offs are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Quick start

You only need [Docker](https://www.docker.com/). This builds and starts MongoDB, the API and the client, then opens <http://localhost:8080>.

```bash
./scripts/start.ps1     # Windows (PowerShell)
./scripts/start.sh      # macOS / Linux
```

Stop it with `docker compose --profile app stop api web`. Ports 5080 and 8080 must be free. The map tiles come from OpenStreetMap, so the browser needs internet access.

## Run for development

MongoDB in Docker, the API and the client on your machine. You need the [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0) and [Node.js 22](https://nodejs.org/). From the repository root, in three terminals:

```bash
docker compose up -d mongo                   # MongoDB on localhost:27017
dotnet run --project server/src/MapApp.Api  # API on http://localhost:5080 (Swagger at /swagger)
cd client && npm install && npm run dev      # client on http://localhost:5173
```

Run one mode at a time: both use port 5080. If MongoDB is not up, the API logs a critical message and exits.

## Using the app

1. **Polygon panel:** click **Add**, click three or more points on the map, then click the first point to close the shape. **Undo** and **Cancel** work while drawing. Optionally type a name and click **Save**.
2. **Objects panel:** choose **Marker** or **Jeep**, click **Add** and click the map to place as many as you like. They stay drafts (`Draft (Unsaved)` in the table) until you click **Save**.
3. **Map Data table:** click a row to focus the map on it, or click a feature on the map to highlight its row. **Delete** removes the selected item; **Delete All** removes every polygon after a confirmation.
4. **Two tabs:** open the same URL twice. A change saved in one appears in the other within one poll interval, and a half-drawn polygon is not lost when the refresh arrives.
5. **Server down:** the table shows a sync problem and keeps the data and drafts; it recovers by itself when the API is back.

| Drawing a polygon | Delete All confirmation |
|---|---|
| ![Drawing](docs/screenshots/02-drawing-polygon.png) | ![Confirmation](docs/screenshots/03-delete-all-confirmation.png) |

![Two tabs in sync](docs/screenshots/04-two-tabs-sync.png)

## API

All routes are under `/api`, with JSON bodies and `[lat, lon]` coordinates. A single item is sent as an array of one; bulk requests (1 to 100 items) are atomic. Errors are RFC 7807 `application/problem+json`. Swagger is available in development ([screenshot](docs/screenshots/05-swagger.png)).

| Request | Success | Errors |
|---|---|---|
| `GET /api/map` (optional `If-None-Match`) | `200` with the board and an `ETag`, or `304` when nothing changed | |
| `POST /api/polygons` with an array of `{ name?, vertices, altitude? }` | `201` | `400`, `413`, `415` |
| `POST /api/objects` with an array of `{ name?, symbolType, position, altitude? }` | `201` | `400`, `413`, `415` |
| `DELETE /api/polygons/{id}` · `DELETE /api/objects/{id}` | `204` | `404` |
| `DELETE /api/polygons` (all polygons) | `204` | |

```jsonc
// POST /api/polygons
[{ "name": "Camp", "vertices": [[32.08, 34.78], [32.09, 34.80], [32.07, 34.81]] }]
// POST /api/objects
[{ "name": null, "symbolType": "jeep", "position": [31.77, 35.21] }]
```

Limits: polygons have 3 to 500 vertices, have a non-zero area and must not intersect themselves; names are at most 100 characters; `symbolType` is `marker` or `jeep`; request bodies are at most 2 MB.

## Configuration

The defaults work out of the box.

| Server variable | Default | Meaning |
|---|---|---|
| `MongoDb__ConnectionString` | `mongodb://localhost:27017` | MongoDB connection string |
| `MongoDb__Database` | `mapapp` | Database name |
| `Cors__AllowedOrigins__0` | `http://localhost:5173` | The one browser origin allowed to call the API (add `__1`, `__2` for more) |
| `Urls` | `http://localhost:5080` | Address the API listens on |

| Client variable (`client/.env`) | Default | Meaning |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:5080` | API base URL |
| `VITE_POLL_INTERVAL_MS` | `10000` | How often to check for changes (500 ms to 5 minutes) |

To point the Docker mode at another MongoDB, copy `.env.example` to `.env` and set `MONGO_URI` and `MONGO_DB`. Keep credentials in that git-ignored file, never in the repository.

## Tests

MongoDB must be running for the integration and end-to-end tests (`docker compose up -d mongo`). They use their own databases and never touch `mapapp`.

```bash
dotnet test server/MapApp.sln                # server: unit + integration
cd client
npm test && npm run lint && npm run build    # client: Vitest, ESLint, type-check, build
npm run e2e                                  # Playwright against a real API and MongoDB
```

The e2e run starts its own API on port 5080 (stop yours first) and its own Vite server on port 5199. Playwright needs a Chromium: run `npx playwright install chromium` once, or set `E2E_CHROMIUM_PATH` to an installed Chrome or Chromium. See [client/e2e/README.md](client/e2e/README.md).

## Known limitations

- No authentication or authorisation, and no editing of existing polygons or objects (create and delete only).
- Updates arrive by polling (default 10 s) rather than push. This is simple and cheap thanks to the `ETag`/304 check, at the cost of up to 10 s of delay; SignalR would be the next step.
- The data write and the version bump are two separate writes, so a crash or kill between them, or two consecutive MongoDB failures, can leave a stale `ETag` until the next change.
- Polygons crossing the antimeridian (longitude 180) are not supported, and the self-intersection check is planar while MongoDB is spherical.
- Drawing is mouse-only; the table and forms are keyboard accessible.

More detail on these and on the design decisions is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Troubleshooting

- **"Port 5173 is already in use":** the dev server is pinned to 5173 because the API allows exactly that origin. Free the port, or run the client on another port and start the API with `Cors__AllowedOrigins__0=http://localhost:<port>`.
- **Container name `/mapapp-mongo` is already in use:** a container from an earlier run exists. Run `docker start mapapp-mongo`, or `docker rm -f mapapp-mongo` first.
- **Start over with empty data:** `docker compose --profile app down -v` also deletes the stored data.
