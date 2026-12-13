# Architecture

Short record of the decisions behind the Map App and the reasons for them.

## Layers

```
React client  --HTTP/JSON-->  Controllers  ->  MapFeatureService  ->  Repository  ->  MongoDB
 (TanStack Query,              (thin: HTTP,     (validate, map,        (queries,       (mapFeatures,
  reducer for drafts)           ETag, status)    persist, version)      compensation)    mapState)
```

- **Controllers** only translate HTTP: route, status code, `ETag`/`304`. No business rules.
- **`MapFeatureService`** is the single business entry point: validation, DTO to entity mapping, persistence, version bump. I deliberately did not add a Facade on top. There is one service with six operations; a facade would only forward calls and add a layer to read through. If the domain grew (users, layers, history) the service would be split by use case, not wrapped.
- **Repository** hides MongoDB behind an interface so the service is unit-tested with fakes.
- Cross-cutting pieces (CORS, exception handler, ETag helpers, startup initializer) live in `Infrastructure/` and `Data/`.

## Data model

**DTO vs entity.** The wire format (DTO) is what the UI needs: `[lat, lon]` pairs, an open ring, ISO timestamps. The stored entity is GeoJSON: `[lon, lat]`, a closed counter-clockwise ring, `bbox`, and a Point `centroid`. `GeoJsonMapper` is the only place that converts between them, so the swap `[lat, lon]` <-> `[lon, lat]` (Leaflet and humans say lat first, GeoJSON and MongoDB say lon first) cannot leak. Clients cannot send `id`, `createdAt`, `centroid` or `bbox`; the server computes them.

**One polymorphic collection.** Polygons and objects live in `mapFeatures`, discriminated by `featureType`. Both are "a GeoJSON geometry plus properties", the table and the map need both together, and a single `2dsphere` index on `geometry` serves both. Type-specific data (`symbolType`) sits in `properties`.

**Index and schema.** `2dsphere` on `geometry`, plus a `$jsonSchema` validator (strict, error) requiring `featureType`, `geometry.type`, `bbox` and timestamps. Both are created idempotently at startup, so a fresh database needs no manual step and a bug cannot persist a malformed document. A second collection, `mapState`, holds one document with the board version.

## Sync: one version, ETag and 304

One counter, `version`, represents the whole board and goes up by one on every change. It lives in the `mapState` document in MongoDB and is bumped with a single atomic `$inc`, so concurrent writers always get distinct, increasing values.

- **ETag.** The decimal version is the (strong) `ETag` of `GET /api/map`, with `Cache-Control: no-cache`. The browser revalidates with `If-None-Match` by itself; the client has no version logic and treats the value as opaque.
- **Cheap polling.** On every `GET` the server reads the stored version (one primary-key lookup) and answers `304` without reading the features if it matches.
- **Several instances.** Nothing is cached in the process, so any number of API instances give the same answer, and a restart loses nothing.
- **Write order.** Features are written first, then the version is bumped. A reader captures the version before the data, so a read racing a write can return newer data under an older tag (one extra `200` later) but never older data under a newer tag. The version is for sync, not locking: mutations are never rejected because of it.
- **When the bump fails.** An insert is undone if the version cannot be bumped after one retry, because new data under the old tag would stay hidden from other clients. A delete cannot be undone, so it still succeeds: the error is logged, and other clients see the deletion at the next change. The data write and the version bump are two separate writes; only a multi-document transaction on a replica set would close that gap, and the compose setup runs a single standalone server.
- **Migration.** At startup, an old `mapState` whose `version` is a string (the earlier GUID form) is reset to the number 1, and a missing document is created with 1. Both steps are idempotent and safe when several instances start together.

## Validation and geometry

- **Self-intersection.** Our own segment-intersection check rejects self-crossing polygons (non-adjacent edges, O(n^2), fine for at most 500 vertices), because it can name the crossing edges in a message the user can act on. MongoDB's `2dsphere` rejection remains as a backstop and is mapped to `400`, never `500`.
- **No area.** A ring whose planar area is below `1e-12` square degrees (all vertices on one line) is rejected with a clear `400`: such a polygon cannot be seen or selected on the map.
- **Ring orientation.** MongoDB accepts a small polygon in either orientation (checked by an integration test), so rings are normalised to counter-clockwise for consistency, not because the database requires it.
- **Planar versus spherical.** Our checks treat lon as x and lat as y, while MongoDB works on a sphere. A very large polygon can pass ours and still be refused by MongoDB; that case lands in the backstop with a generic message. For the same reason the centroid is a planar area-weighted centroid and may lie outside a concave polygon.

## Atomic bulk writes

MongoDB `insertMany` is not transactional on a standalone server, and the compose setup runs one. Atomicity is therefore by compensation: validation of the whole batch happens before any write; ids are assigned before the insert; if the insert fails halfway, or the version cannot be bumped after a retry, the already inserted ids are deleted (cleanup ignores request cancellation on purpose). The alternative, a replica set with multi-document transactions, adds operational weight this scale does not justify.

## Client state

- **Server state: TanStack Query.** Caching, polling (`refetchInterval`, paused in background tabs), retries, loading and error states come from the library. Mutations update the cache from the response, then revalidate.
- **Defensive boundary.** `mapApi.ts` is the only place that touches `fetch`. It checks the response shape (a wrong shape becomes a `502` `ApiError`), drops saved items whose geometry cannot be drawn (with a console warning) so one bad record cannot blank the map, and forwards React Query's `AbortSignal` so a superseded request is really cancelled.
- **Local state: a reducer.** Drafts (the polygon being drawn, unsaved objects), the current mode and the selection are UI state with many coupled transitions, so they live in one pure, unit-tested reducer.
- **Why drafts survive polls.** Drafts are never in the query cache, so a refetch cannot overwrite them. After each refresh only the *selection* is pruned of ids that no longer exist (deleted in another tab). The table merges saved rows and draft rows at render time.
- **Same-tick double submit.** A mutation's `isPending` flag only updates after a render, so a fast double click could send two requests. Each action also checks a `useRef` flag set synchronously, closing that gap.
- Responses are shape-checked before use, and an error boundary catches render failures.

## Security posture

- CORS: one configured origin, methods `GET, POST, DELETE`, header `Content-Type`, exposed `ETag`; no wildcard.
- Limits: 2 MB body, 1..100 items per bulk, 500 vertices, name length, coordinate and altitude ranges; Kestrel header size and timeouts.
- Errors are RFC 7807 `ProblemDetails`. A `500` carries a generic title only; stack traces, exception text and connection strings are logged server-side. Client mistakes are logged without a stack trace, and the framework's duplicate exception log is silenced so a `400` is not reported as a server failure.
- MongoDB is bound to `127.0.0.1` in compose; there are no secrets in the repository.

## Known limitations

- **No authentication or authorisation.** Anyone who can reach the API can read and delete everything.
- Polling instead of push. Several API instances are safe for the version, but each `304` check costs one primary-key read.
- **No edit.** A feature is created and deleted, never modified.
- **Antimeridian:** polygons crossing longitude 180 are unsupported.
- **Stale ETag edge cases:** the data write and the version bump are two writes. If the bump fails twice and the compensating delete of an insert also fails, new data sits under the old version until the next change; after a delete whose bump failed twice, the same happens for the deletion. The same gap opens if the process is killed between the two writes, with no MongoDB failure at all. The effect is a stale view until the next change, not data loss; a replica-set transaction would remove it.
- Planar self-intersection check versus spherical storage (above); tiles come from public OpenStreetMap servers.

## Packaging

`docker compose --profile app up --build` builds two small images: the API (multi-stage .NET SDK to ASP.NET runtime, non-root user) and the client (Vite build served by nginx), and runs them next to MongoDB. The API address is baked into the client at build time (`VITE_API_BASE_URL`) and the API allows exactly one browser origin (`Cors__AllowedOrigins__0`), so both are set together in `docker-compose.yml`. The containers run in Production, so Swagger is off. This mode is meant for a single machine: the ports are bound to `localhost`, and serving other hosts would need a reverse proxy and a different CORS and host configuration. There is no TLS or authentication; see the limitations above.

## Next steps

Edit support for polygons and objects; authentication and per-user ownership; server push (SSE or WebSockets) replacing polling; MongoDB change streams to avoid polling the version; spherical or antimeridian-aware geometry validation; CI running the unit, integration and e2e suites.
