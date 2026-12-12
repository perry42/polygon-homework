export const DEFAULT_POLL_INTERVAL_MS = 10_000;
const MIN_POLL_INTERVAL_MS = 500;
const MAX_POLL_INTERVAL_MS = 300_000;

export function parsePollInterval(raw: string | undefined): number {
  const parsed = Number(raw);
  const valid =
    raw !== undefined && parsed >= MIN_POLL_INTERVAL_MS && parsed <= MAX_POLL_INTERVAL_MS;
  return valid ? parsed : DEFAULT_POLL_INTERVAL_MS;
}
