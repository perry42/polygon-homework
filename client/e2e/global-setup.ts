import { startApi, stopApi } from './support/apiProcess';
import { dropE2eDatabase } from './support/database';

export default async function globalSetup(): Promise<() => Promise<void>> {
  dropE2eDatabase();
  await startApi();
  return async () => {
    await stopApi();
    dropE2eDatabase();
  };
}
