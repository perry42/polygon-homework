import { type Browser } from '@playwright/test';
import { createJeep, getMap } from './support/api';
import { startApi, stopApi } from './support/apiProcess';
import { Board, TRIANGLE } from './support/board';
import { expect, test } from './support/fixtures';

const SYNC_TIMEOUT = 15_000;

async function openSecondTab(browser: Browser): Promise<{ board: Board; close: () => Promise<void> }> {
  const context = await browser.newContext();
  const page = await context.newPage();
  return { board: await Board.open(page), close: () => context.close() };
}

test.describe('AC-6 multi-station sync and resilience', () => {
  test('polls with revalidation and answers 304 when nothing changed', async ({ board, page }) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    const statuses: number[] = [];
    const mapRequests = new Set<string>();
    cdp.on('Network.requestWillBeSent', (event) => {
      if (event.request.url.endsWith('/api/map')) {
        mapRequests.add(event.requestId);
      }
    });
    cdp.on('Network.responseReceivedExtraInfo', (event) => {
      if (mapRequests.has(event.requestId)) {
        statuses.push(event.statusCode);
      }
    });
    await expect.poll(() => statuses.length, { timeout: SYNC_TIMEOUT }).toBeGreaterThanOrEqual(3);
    expect(statuses).toEqual(statuses.map(() => 304));
    await expect(board.dataPanel).toBeVisible();
  });

  test('a draft polygon survives a poll that brings in a jeep saved from another tab', async ({ board, browser }) => {
    await board.startPolygon([TRIANGLE[0], TRIANGLE[1]], false);
    const pathsBefore = await board.draftPolygonPaths().count();

    const other = await openSecondTab(browser);
    try {
      await other.board.placeObject('jeep', { dx: 100, dy: 100 }, 'Remote Jeep');
      await other.board.stopPlacing();
      await other.board.objectButton('Save').click();
      await expect(other.board.toast('Object saved.')).toBeVisible();
    } finally {
      await other.close();
    }

    await expect(board.rowByText('Remote Jeep')).toHaveCount(1, { timeout: SYNC_TIMEOUT });
    await expect(board.page.locator('.leaflet-object-pane .leaflet-marker-icon')).toHaveCount(1);
    await expect(board.draftPolygonPaths()).toHaveCount(pathsBefore);
    await expect(board.polygonButton('Undo')).toBeEnabled();

    await board.clickMap(TRIANGLE[2]);
    await board.clickMap(TRIANGLE[0]);
    await expect(board.draftRows()).toHaveCount(1);
    await board.polygonButton('Save').click();
    await expect(board.toast('Polygon saved.')).toBeVisible();
  });

  test('a selection is cleared when another tab deletes the selected object', async ({ board, request, browser }) => {
    const jeep = await createJeep(request, [31.5, 34.8], 'Doomed');
    await expect(board.rowByText('Doomed')).toHaveCount(1, { timeout: SYNC_TIMEOUT });
    await board.selectRow(board.rowByText('Doomed'));
    await expect(board.objectButton('Delete')).toBeEnabled();

    const other = await openSecondTab(browser);
    try {
      await expect(other.board.rowByText('Doomed')).toHaveCount(1);
      await other.board.selectRow(other.board.rowByText('Doomed'));
      await other.board.objectButton('Delete').click();
      await expect(other.board.toast('Object deleted.')).toBeVisible();
    } finally {
      await other.close();
    }

    await expect(board.rowByText('Doomed')).toHaveCount(0, { timeout: SYNC_TIMEOUT });
    await expect(board.objectButton('Delete')).toBeDisabled();
    await expect(board.page.getByRole('alert')).toHaveCount(0);
    expect((await getMap(request)).objects.find((o) => o.id === jeep.id)).toBeUndefined();
  });

  test('server down shows Sync problem and keeps data and drafts; it recovers after restart', async ({ board, request }) => {
    await createJeep(request, [31.5, 34.8], 'Survivor');
    await expect(board.rowByText('Survivor')).toHaveCount(1, { timeout: SYNC_TIMEOUT });
    await board.startPolygon([TRIANGLE[0], TRIANGLE[1], TRIANGLE[2]], true);
    await expect(board.draftRows()).toHaveCount(1);

    await stopApi();
    try {
      await expect(board.dataPanel.getByText('Sync problem')).toBeVisible({ timeout: SYNC_TIMEOUT });
      await board.page.screenshot({ path: 'e2e/.results/ac6-sync-problem.png' });
      await expect(board.rowByText('Survivor')).toHaveCount(1);
      await expect(board.draftRows()).toHaveCount(1);
    } finally {
      await startApi();
    }
    await expect(board.dataPanel.getByText('Sync problem')).toHaveCount(0, { timeout: SYNC_TIMEOUT });
    await expect(board.rowByText('Survivor')).toHaveCount(1);
    await expect(board.draftRows()).toHaveCount(1);
  });
});
