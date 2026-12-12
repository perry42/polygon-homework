import { expect, type Locator, type Page } from '@playwright/test';

export type MapPoint = { dx: number; dy: number };

export class Board {
  readonly map: Locator;
  readonly polygonPanel: Locator;
  readonly objectsPanel: Locator;
  readonly dataPanel: Locator;
  readonly rows: Locator;

  constructor(readonly page: Page) {
    this.map = page.locator('.leaflet-container');
    this.polygonPanel = page.getByRole('region', { name: 'Polygon', exact: true });
    this.objectsPanel = page.getByRole('region', { name: 'Objects', exact: true });
    this.dataPanel = page.getByRole('region', { name: 'Map Data', exact: true });
    this.rows = this.dataPanel.locator('tbody tr');
  }

  static async open(page: Page): Promise<Board> {
    await page.goto('/');
    const board = new Board(page);
    await expect(board.map).toBeVisible();
    await expect(board.dataPanel.getByText('Loading map data...')).toHaveCount(0);
    return board;
  }

  polygonButton(name: string): Locator {
    return this.polygonPanel.getByRole('button', { name, exact: true });
  }

  objectButton(name: string): Locator {
    return this.objectsPanel.getByRole('button', { name, exact: true });
  }

  toast(text: string): Locator {
    return this.page.getByRole('status').filter({ hasText: text });
  }

  draftRows(): Locator {
    return this.rows.filter({ hasText: 'Draft (Unsaved)' });
  }

  async clickMap(point: MapPoint, options: { button?: 'left' | 'right' } = {}): Promise<void> {
    const box = await this.map.boundingBox();
    if (!box) {
      throw new Error('Map has no bounding box.');
    }
    await this.page.mouse.click(box.x + box.width / 2 + point.dx, box.y + box.height / 2 + point.dy, options);
  }

  async mapCenter(): Promise<{ x: number; y: number }> {
    const box = await this.map.boundingBox();
    if (!box) {
      throw new Error('Map has no bounding box.');
    }
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  draftPolygonPaths(): Locator {
    return this.map.locator('.leaflet-polygon-pane path');
  }

  async startPolygon(vertices: readonly MapPoint[], close: boolean): Promise<void> {
    await this.polygonButton('Add').click();
    for (const vertex of vertices) {
      await this.clickMap(vertex);
    }
    if (close) {
      const [first] = vertices;
      if (!first) {
        throw new Error('No vertices given.');
      }
      await this.clickMap(first);
    }
  }

  async placeObject(symbol: 'marker' | 'jeep', point: MapPoint, name?: string): Promise<void> {
    await this.objectsPanel.getByLabel('Symbol').selectOption(symbol);
    await this.objectsPanel.getByLabel('Name (optional)').fill(name ?? '');
    if ((await this.objectButton('Add').getAttribute('aria-pressed')) !== 'true') {
      await this.objectButton('Add').click();
    }
    await this.clickMap(point);
  }

  async stopPlacing(): Promise<void> {
    if ((await this.objectButton('Add').getAttribute('aria-pressed')) === 'true') {
      await this.objectButton('Add').click();
    }
  }

  rowByText(text: string): Locator {
    return this.rows.filter({ hasText: text });
  }

  async selectRow(row: Locator): Promise<void> {
    await row.locator('.row-select').click();
  }
}

export const TRIANGLE: readonly [MapPoint, MapPoint, MapPoint] = [
  { dx: -120, dy: -90 },
  { dx: 120, dy: -90 },
  { dx: 0, dy: 110 },
];
