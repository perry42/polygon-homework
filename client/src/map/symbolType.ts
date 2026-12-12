import type { SymbolType } from '../types';

export const FALLBACK_SYMBOL: SymbolType = 'marker';

export function isSymbolType(value: unknown): value is SymbolType {
  return value === 'marker' || value === 'jeep';
}
