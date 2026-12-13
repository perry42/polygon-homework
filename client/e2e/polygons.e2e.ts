import { getMap } from './support/api';
import { TRIANGLE } from './support/board';
import { expect, test } from './support/fixtures';

test.describe('AC-1 map and polygon drawing', () => {
  test('renders the map with a live cursor readout', async ({ board, page }) => {
    await expect(board.map).toBeVisible();
    await expect(page.locator('.leaflet-tile-pane')).toBeAttached();
    await board.clickMap({ dx: 0, dy: 0 });
    await expect(page.getByRole('status', { name: 'Cursor position' })).toContainText(/Lat\s+\d+\.\d{5}\s+Lon\s+\d+\.\d{5}/);
  });

  test('closes on the start point, needs three points, supports right-click undo and Escape', async ({ board }) => {
    await board.polygonButton('Add').click();
    await board.clickMap(TRIANGLE[0]);
    await board.clickMap(TRIANGLE[1]);
    await board.clickMap(TRIANGLE[0]);
    await expect(board.draftRows()).toHaveCount(0);
    await expect(board.polygonButton('Save')).toBeDisabled();

    await board.clickMap(TRIANGLE[2]);
    await expect(board.draftPolygonPaths()).toHaveCount(5);
    await board.clickMap({ dx: 0, dy: 0 }, { button: 'right' });
    await expect(board.draftPolygonPaths()).toHaveCount(4);
    await board.clickMap(TRIANGLE[2]);
    await board.clickMap(TRIANGLE[0]);
    await expect(board.draftRows()).toHaveCount(1);
    await expect(board.polygonButton('Save')).toBeEnabled();
  });

  test('Escape cancels an unfinished polygon', async ({ board, page }) => {
    await board.startPolygon([TRIANGLE[0], TRIANGLE[1]], false);
    await expect(board.draftPolygonPaths()).not.toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(board.draftPolygonPaths()).toHaveCount(0);
    await expect(board.draftRows()).toHaveCount(0);
  });
});

test.describe('AC-2 polygon Add / Save / Delete / Delete All', () => {
  test('saves a drawn polygon to the server and deletes the selected one', async ({ board, request }) => {
    await board.startPolygon(TRIANGLE, true);
    const saveRequests: string[] = [];
    board.page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().endsWith('/api/polygons')) {
        saveRequests.push(req.url());
      }
    });
    await board.polygonButton('Save').dblclick();
    await expect(board.toast('Polygon saved.')).toBeVisible();
    await expect(board.draftRows()).toHaveCount(0);
    await expect(board.rows).toHaveCount(1);
    expect(saveRequests).toHaveLength(1);

    const { polygons } = await getMap(request);
    expect(polygons).toHaveLength(1);
    expect(polygons[0]?.vertices).toHaveLength(3);

    await expect(board.polygonButton('Delete')).toBeDisabled();
    await board.selectRow(board.rows.first());
    await expect(board.polygonButton('Delete')).toBeEnabled();
    await board.polygonButton('Delete').click();
    await expect(board.toast('Polygon deleted.')).toBeVisible();
    await expect(board.rows).toHaveCount(0);
    expect((await getMap(request)).polygons).toHaveLength(0);
  });

  test('Delete All asks for confirmation, Cancel keeps data, Confirm removes every polygon', async ({ board, request }) => {
    for (const name of ['Alpha', 'Bravo']) {
      await board.polygonPanel.getByLabel('Name (optional)').fill(name);
      const offset = name === 'Alpha' ? -60 : 60;
      await board.startPolygon(TRIANGLE.map((p) => ({ dx: p.dx + offset, dy: p.dy })), true);
      await board.polygonButton('Save').click();
      await expect(board.toast('Polygon saved.')).toBeVisible();
      await expect(board.rowByText(name)).toHaveCount(1);
    }
    expect((await getMap(request)).polygons).toHaveLength(2);

    await board.polygonButton('Delete All').click();
    const dialog = board.page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(board.rows).toHaveCount(2);
    expect((await getMap(request)).polygons).toHaveLength(2);

    await board.polygonButton('Delete All').click();
    await board.page.getByRole('dialog').getByRole('button', { name: /Delete/ }).click();
    await expect(board.toast('All polygons deleted.')).toBeVisible();
    await expect(board.rows).toHaveCount(0);
    expect((await getMap(request)).polygons).toHaveLength(0);
  });
});
