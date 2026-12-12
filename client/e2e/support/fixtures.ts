import { test as base, expect } from '@playwright/test';
import { resetBoard } from './api';
import { Board } from './board';

export const test = base.extend<{ board: Board }>({
  board: async ({ page, request }, provide) => {
    await resetBoard(request);
    await provide(await Board.open(page));
  },
});

export { expect };
