import { createJeep } from './support/api';
import { expect, test } from './support/fixtures';

const LONG_NAME = 'An extremely long object name that should definitely be truncated with an ellipsis in the table';

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
]) {
  test(`UX layout ${viewport.width}x${viewport.height}: the document never scrolls and long names truncate`, async ({
    board,
    page,
    request,
  }) => {
    await page.setViewportSize(viewport);
    await createJeep(request, [31.5, 34.8], LONG_NAME);
    for (let i = 0; i < 25; i += 1) {
      await createJeep(request, [31.4 + i * 0.01, 34.6], `Jeep ${i}`);
    }
    await expect(board.rowByText(LONG_NAME.slice(0, 20))).toHaveCount(1, { timeout: 10_000 });

    const overflow = await page.evaluate(() => ({
      documentWidth: document.documentElement.scrollWidth - innerWidth,
      documentHeight: document.documentElement.scrollHeight - innerHeight,
      bodyHeight: document.body.scrollHeight - innerHeight,
    }));
    expect(overflow).toEqual({ documentWidth: 0, documentHeight: 0, bodyHeight: 0 });

    const nameCell = board.rowByText(LONG_NAME.slice(0, 20)).locator('td').first();
    const truncated = await nameCell.evaluate((cell) => {
      const label = cell.querySelector<HTMLElement>('[title]') ?? cell;
      return label.scrollWidth > label.clientWidth;
    });
    expect(truncated).toBe(true);
  });
}
