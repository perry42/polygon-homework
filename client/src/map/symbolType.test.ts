import { describe, expect, it } from 'vitest';
import { isSymbolType } from './symbolType';

describe('isSymbolType', () => {
  it('accepts only the contract values', () => {
    expect(isSymbolType('marker')).toBe(true);
    expect(isSymbolType('jeep')).toBe(true);
    expect(isSymbolType('tank')).toBe(false);
    expect(isSymbolType(undefined)).toBe(false);
    expect(isSymbolType('Jeep')).toBe(false);
  });
});
