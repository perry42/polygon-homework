import { describe, expect, it } from 'vitest';
import { formatCoordinate } from './formatCoordinate';

describe('formatCoordinate', () => {
  it('formats finite numbers with the requested decimals', () => {
    expect(formatCoordinate(31.5, 5)).toBe('31.50000');
  });

  it('renders a dash for non-finite or missing values instead of throwing', () => {
    expect(formatCoordinate(Number.NaN, 6)).toBe('-');
    expect(formatCoordinate(Number.POSITIVE_INFINITY, 6)).toBe('-');
    expect(formatCoordinate(undefined as unknown as number, 6)).toBe('-');
  });
});
