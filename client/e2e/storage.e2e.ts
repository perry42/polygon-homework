import { API_URL } from './support/env';
import { getMap, required, resetBoard } from './support/api';
import { dumpFeatures } from './support/database';
import { TRIANGLE } from './support/board';
import { expect, test } from './support/fixtures';

test.describe('AC-5 persistence through the REST API into MongoDB as GeoJSON', () => {
  test('saved data survives a reload and is stored as GeoJSON with lon,lat order', async ({ board, request, page }) => {
    await board.polygonPanel.getByLabel('Name (optional)').fill('Zone');
    await board.startPolygon(TRIANGLE, true);
    await board.polygonButton('Save').click();
    await expect(board.toast('Polygon saved.')).toBeVisible();
    await board.placeObject('marker', { dx: -200, dy: 130 }, 'Pin');
    await board.placeObject('jeep', { dx: 200, dy: 130 }, 'Rover');
    await board.stopPlacing();
    await board.objectButton('Save').click();
    await expect(board.toast('2 objects saved.')).toBeVisible();

    await page.reload();
    await expect(board.rows).toHaveCount(3);
    for (const label of ['Zone', 'Pin', 'Rover']) {
      await expect(board.rowByText(label)).toHaveCount(1);
    }

    const map = await getMap(request);
    const polygon = required(map.polygons[0], 'a saved polygon');
    const marker = required(
      map.objects.find((o) => o.symbolType === 'marker'),
      'a saved marker',
    );

    const stored = dumpFeatures();
    expect(stored.features).toHaveLength(3);

    const storedPolygon = required(
      stored.features.find((f) => f.featureType === 'polygon'),
      'a stored polygon',
    );
    expect(storedPolygon.geometry.type).toBe('Polygon');
    const ring = required((storedPolygon.geometry.coordinates as number[][][])[0], 'the exterior ring');
    expect(ring).toHaveLength(polygon.vertices.length + 1);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    const apiVertices = polygon.vertices.map(([lat, lon]) => [lon, lat]);
    for (const vertex of apiVertices) {
      expect(ring).toContainEqual(vertex);
    }
    expect(storedPolygon.bbox).toHaveLength(4);
    expect(storedPolygon.bbox[0]).toBeCloseTo(polygon.bbox[0][1], 9);
    expect(storedPolygon.bbox[1]).toBeCloseTo(polygon.bbox[0][0], 9);
    expect(storedPolygon.bbox[2]).toBeCloseTo(polygon.bbox[1][1], 9);
    expect(storedPolygon.bbox[3]).toBeCloseTo(polygon.bbox[1][0], 9);
    expect(storedPolygon).toHaveProperty('altitude', null);

    const storedMarker = required(
      stored.features.find((f) => f.properties.symbolType === 'marker'),
      'a stored marker',
    );
    expect(storedMarker.geometry.type).toBe('Point');
    expect(storedMarker.geometry.coordinates).toEqual([marker.position[1], marker.position[0]]);
    expect(storedMarker.bbox).toEqual([marker.position[1], marker.position[0], marker.position[1], marker.position[0]]);
    expect(storedMarker).toHaveProperty('altitude', null);

    const geoIndex = stored.indexes.find((index) => index.key.geometry === '2dsphere');
    expect(geoIndex).toBeDefined();
    expect(stored.options.validator).toBeDefined();
  });

  test('GET /api/map answers 304 for a matching If-None-Match and a new ETag after a change', async ({ request }) => {
    const first = await request.get(`${API_URL}/api/map`);
    const etag = required(first.headers().etag, 'an ETag header');
    expect(etag).toMatch(/^"[0-9a-f]{32}"$/);
    expect(first.headers()['cache-control']).toContain('no-cache');

    const revalidated = await request.get(`${API_URL}/api/map`, { headers: { 'If-None-Match': etag } });
    expect(revalidated.status()).toBe(304);

    const created = await request.post(`${API_URL}/api/objects`, {
      data: [{ symbolType: 'marker', position: [31.5, 34.8] }],
    });
    expect(created.status()).toBe(201);
    const after = await request.get(`${API_URL}/api/map`, { headers: { 'If-None-Match': etag } });
    expect(after.status()).toBe(200);
    expect(after.headers().etag).not.toBe(etag);
  });

  test('invalid input is rejected with ProblemDetails and nothing is stored', async ({ request }) => {
    await resetBoard(request);
    const bad: { label: string; path: string; data: unknown }[] = [
      { label: 'latitude out of range', path: 'objects', data: [{ symbolType: 'jeep', position: [91, 10] }] },
      { label: 'longitude out of range', path: 'objects', data: [{ symbolType: 'jeep', position: [10, 181] }] },
      { label: 'empty array', path: 'objects', data: [] },
      { label: 'unknown symbol', path: 'objects', data: [{ symbolType: 'tank', position: [10, 10] }] },
      { label: 'two vertices', path: 'polygons', data: [{ vertices: [[10, 10], [11, 11]] }] },
      { label: 'bow-tie polygon', path: 'polygons', data: [{ vertices: [[0, 0], [1, 1], [1, 0], [0, 1]] }] },
    ];
    for (const { label, path, data } of bad) {
      const response = await request.post(`${API_URL}/api/${path}`, { data });
      expect(response.status(), label).toBe(400);
      expect(response.headers()['content-type'], label).toContain('application/problem+json');
    }
    const empty = await request.post(`${API_URL}/api/polygons`);
    expect([400, 415]).toContain(empty.status());

    const map = await getMap(request);
    expect(map.polygons).toHaveLength(0);
    expect(map.objects).toHaveLength(0);
  });

  test('deleting an unknown id is a 404', async ({ request }) => {
    expect((await request.delete(`${API_URL}/api/objects/aaaaaaaaaaaaaaaaaaaaaaaa`)).status()).toBe(404);
    expect((await request.delete(`${API_URL}/api/polygons/not-an-id`)).status()).toBe(404);
  });
});
