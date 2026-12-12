export const DEFAULT_POLL_INTERVAL_MS = 10_000;

export function parsePollInterval(raw: string | undefined): number {
  const parsed = Number(raw);
  return raw !== undefined && Number.isFinite(parsed) && parsed >= 500 ? parsed : DEFAULT_POLL_INTERVAL_MS;
}
