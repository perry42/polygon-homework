import { getMap, required } from './support/api';
import { TRIANGLE } from './support/board';
import { expect, test } from './support/fixtures';

test.describe('AC-3 objects', () => {
  test('places a marker and a jeep as drafts, saves them in one request, then deletes the selected one', async ({
    board,
    request,
  }) => {
    await board.placeObject('marker', { dx: -150, dy: 0 }, 'M1');
    await board.placeObject('jeep', { dx: 150, dy: 0 }, 'J1');
    await board.placeObject('jeep', { dx: 150, dy: 80 }, 'J2');
    await board.stopPlacing();
    await expect(board.page.locator('.leaflet-object-pane .leaflet-marker-icon')).toHaveCount(3);
    await expect(board.draftRows()).toHaveCount(3);

    const posts: number[] = [];
    board.page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().endsWith('/api/objects')) {
        posts.push(1);
      }
    });
    await board.objectButton('Save').click();
    await expect(board.toast('3 objects saved.')).toBeVisible();
    expect(posts).toHaveLength(1);
    await expect(board.draftRows()).toHaveCount(0);

    const { objects } = await getMap(request);
    expect(objects.map((o) => o.symbolType).sort()).toEqual(['jeep', 'jeep', 'marker']);

    await expect(board.objectButton('Delete')).toBeDisabled();
    await board.selectRow(board.rowByText('J1'));
    await expect(board.objectButton('Delete')).toBeEnabled();
    await board.objectButton('Delete').click();
    await expect(board.toast('Object deleted.')).toBeVisible();
    await expect(board.rowByText('J1')).toHaveCount(0);
    expect((await getMap(request)).objects).toHaveLength(2);
  });
});

test.describe('AC-4 Map Data table', () => {
  test('shows drafts greyed with X, discards locally without network, and updates after Save and Delete', async ({
    board,
    request,
    page,
  }) => {
    await board.placeObject('marker', { dx: -200, dy: 120 }, 'Gate');
    await board.placeObject('jeep', { dx: 200, dy: 150 });
    await board.stopPlacing();
    await board.startPolygon(TRIANGLE, true);

    await expect(board.draftRows()).toHaveCount(3);
    await expect(board.dataPanel.getByRole('button', { name: 'Discard draft' })).toHaveCount(3);
    await expect(board.dataPanel.getByRole('columnheader')).toHaveText(['Object', 'Lat', 'Lon']);

    const writes: string[] = [];
    page.on('request', (req) => {
      if (req.method() !== 'GET') {
        writes.push(`${req.method()} ${req.url()}`);
      }
    });
    await board.rowByText('Gate').getByRole('button', { name: 'Discard draft' }).click();
    await expect(board.draftRows()).toHaveCount(2);
    await expect(board.page.locator('.leaflet-object-pane .leaflet-marker-icon')).toHaveCount(1);
    expect(writes).toEqual([]);

    await board.placeObject('marker', { dx: -200, dy: 120 }, 'Gate');
    await board.stopPlacing();
    await board.page.screenshot({ path: 'e2e/.results/ac4-drafts.png' });

    await board.selectRow(board.draftRows().filter({ hasText: 'Polygon' }));
    await expect(board.polygonButton('Delete')).toBeDisabled();
    await expect(board.draftRows().filter({ hasText: 'Polygon' })).toHaveAttribute('aria-current', 'true');

    await board.polygonButton('Save').click();
    await expect(board.toast('Polygon saved.')).toBeVisible();
    await board.objectButton('Save').click();
    await expect(board.toast('2 objects saved.')).toBeVisible();
    await expect(board.draftRows()).toHaveCount(0);
    await expect(board.rows).toHaveCount(3);

    const map = await getMap(request);
    const polygon = required(map.polygons[0], 'a saved polygon');
    const polygonRow = board.rowByText('Polygon');
    await expect(polygonRow.locator('td').nth(1)).toHaveText(polygon.centroid[0].toFixed(6));
    await expect(polygonRow.locator('td').nth(2)).toHaveText(polygon.centroid[1].toFixed(6));
    for (const object of map.objects) {
      const row = board.rows.filter({ has: board.page.locator('td', { hasText: object.position[0].toFixed(6) }) });
      await expect(row).toHaveCount(1);
      await expect(row.locator('td').nth(2)).toHaveText(object.position[1].toFixed(6));
    }
    await board.page.screenshot({ path: 'e2e/.results/ac4-saved.png' });

    await board.selectRow(board.rowByText('Gate'));
    await board.objectButton('Delete').click();
    await expect(board.rows).toHaveCount(2);
    await expect(board.rowByText('Gate')).toHaveCount(0);
  });

  test('row click focuses the map on the object and enables Delete', async ({ board }) => {
    await board.placeObject('jeep', { dx: 380, dy: -250 }, 'Far');
    await board.stopPlacing();
    await board.objectButton('Save').click();
    await expect(board.toast('Object saved.')).toBeVisible();
    const center = await board.mapCenter();
    const icon = board.page.locator('.leaflet-object-pane .leaflet-marker-icon');
    const before = await icon.boundingBox();
    expect(Math.abs((before?.x ?? 0) - center.x)).toBeGreaterThan(200);

    await board.selectRow(board.rowByText('Far'));
    await expect(board.objectButton('Delete')).toBeEnabled();
    await expect
      .poll(async () => {
        const box = await icon.boundingBox();
        return box ? Math.hypot(box.x + box.width / 2 - center.x, box.y + box.height / 2 - center.y) : Infinity;
      })
      .toBeLessThan(60);
  });

  test('polygon row click fits the map to the polygon', async ({ board }) => {
    await board.startPolygon(TRIANGLE.map((p) => ({ dx: p.dx * 0.2 + 300, dy: p.dy * 0.2 })), true);
    await board.polygonButton('Save').click();
    await expect(board.toast('Polygon saved.')).toBeVisible();
    const center = await board.mapCenter();
    await board.selectRow(board.rows.first());
    await expect(board.polygonButton('Delete')).toBeEnabled();
    await expect
      .poll(async () => {
        const box = await board.map.locator('.leaflet-polygon-pane path').first().boundingBox();
        return box ? Math.hypot(box.x + box.width / 2 - center.x, box.y + box.height / 2 - center.y) : Infinity;
      })
      .toBeLessThan(80);
  });
});
