import L from 'leaflet';
import type { SymbolType } from '../types';
import { GLYPHS } from './iconGlyphs';
import { FALLBACK_SYMBOL, isSymbolType } from './symbolType';

export type ObjectIconState = 'saved' | 'draft' | 'selected';

export interface ObjectVisual {
  icon: L.DivIcon;
  zIndexOffset: number;
}

export const OBJECT_Z_INDEX_OFFSET = 1000;

function buildSvg(symbolType: SymbolType, state: ObjectIconState): string {
  const { size, ringCenter, shapes } = GLYPHS[symbolType];
  const [width, height] = size;
  const ringClass = { saved: null, draft: 'object-icon__ring', selected: 'object-icon__halo' }[state];
  const ring = ringClass
    ? `<circle class="${ringClass}" cx="${ringCenter[0]}" cy="${ringCenter[1]}" r="16" />`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true" focusable="false">${ring}${shapes}</svg>`;
}

const visualCache = new Map<string, ObjectVisual>();

export function createObjectVisual(
  requestedType: string,
  state: ObjectIconState = 'saved',
): ObjectVisual {
  const symbolType: SymbolType = isSymbolType(requestedType) ? requestedType : FALLBACK_SYMBOL;
  const key = `${symbolType}:${state}`;
  const cached = visualCache.get(key);
  if (cached) {
    return cached;
  }
  const { size, anchor } = GLYPHS[symbolType];
  const icon = L.divIcon({
    html: buildSvg(symbolType, state),
    className: `object-icon object-icon--${symbolType} object-icon--${state}`,
    iconSize: size,
    iconAnchor: anchor,
  });
  const visual = { icon, zIndexOffset: OBJECT_Z_INDEX_OFFSET };
  visualCache.set(key, visual);
  return visual;
}
