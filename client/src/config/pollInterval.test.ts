import { describe, expect, it } from 'vitest';
import { DEFAULT_POLL_INTERVAL_MS, parsePollInterval } from './pollInterval';

describe('parsePollInterval', () => {
  it('defaults to 10 seconds when unset or invalid', () => {
    expect(parsePollInterval(undefined)).toBe(DEFAULT_POLL_INTERVAL_MS);
    expect(parsePollInterval('abc')).toBe(DEFAULT_POLL_INTERVAL_MS);
    expect(parsePollInterval('')).toBe(DEFAULT_POLL_INTERVAL_MS);
    expect(parsePollInterval('100')).toBe(DEFAULT_POLL_INTERVAL_MS);
  });

  it('accepts a sensible override', () => {
    expect(parsePollInterval('2000')).toBe(2000);
  });
});
