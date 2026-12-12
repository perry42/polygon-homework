import { describe, expect, it } from 'vitest';
import { DEFAULT_POLL_INTERVAL_MS, parsePollInterval } from './pollInterval';

describe('parsePollInterval', () => {
  it('defaults to 10 seconds when unset or invalid', () => {
    expect(parsePollInterval(undefined)).toBe(DEFAULT_POLL_INTERVAL_MS);
    expect(parsePollInterval('abc')).toBe(DEFAULT_POLL_INTERVAL_MS);
    expect(parsePollInterval('')).toBe(DEFAULT_POLL_INTERVAL_MS);
    expect(parsePollInterval('100')).toBe(DEFAULT_POLL_INTERVAL_MS);
    expect(parsePollInterval('Infinity')).toBe(DEFAULT_POLL_INTERVAL_MS);
  });

  it('falls back to the default above 5 minutes and above the timer limit', () => {
    expect(parsePollInterval('300001')).toBe(DEFAULT_POLL_INTERVAL_MS);
    expect(parsePollInterval('2147483648')).toBe(DEFAULT_POLL_INTERVAL_MS);
    expect(parsePollInterval('300000')).toBe(300_000);
  });

  it('accepts a sensible override', () => {
    expect(parsePollInterval('2000')).toBe(2000);
  });
});
