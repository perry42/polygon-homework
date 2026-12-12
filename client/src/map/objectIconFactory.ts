import L from 'leaflet';
import type { SymbolType } from '../types';
import { GLYPHS } from './iconGlyphs';
import { FALLBACK_SYMBOL, isSymbolType } from './symbolType';

export type ObjectIconState = 'saved' | 'draft' | 'selected' | 'draftSelected';

const STATE_CLASSES: Record<ObjectIconState, string> = {
  saved: 'object-icon--saved',
  draft: 'object-icon--draft',
  selected: 'object-icon--selected',
  draftSelected: 'object-icon--draft object-icon--selected',
};

export interface ObjectVisual {
  icon: L.DivIcon;
  zIndexOffset: number;
}

export const OBJECT_Z_INDEX_OFFSET = 1000;

function buildSvg(symbolType: SymbolType, state: ObjectIconState): string {
  const { size, ringCenter, shapes } = GLYPHS[symbolType];
  const [width, height] = size;
  const [cx, cy] = ringCenter;
  const circles = {
    saved: '',
    draft: `<circle class="object-icon__ring" cx="${cx}" cy="${cy}" r="16" />`,
    selected: `<circle class="object-icon__halo" cx="${cx}" cy="${cy}" r="16" />`,
    draftSelected: `<circle class="object-icon__halo" cx="${cx}" cy="${cy}" r="19" /><circle class="object-icon__ring" cx="${cx}" cy="${cy}" r="16" />`,
  }[state];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true" focusable="false">${circles}${shapes}</svg>`;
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
    className: `object-icon object-icon--${symbolType} ${STATE_CLASSES[state]}`,
    iconSize: size,
    iconAnchor: anchor,
  });
  const visual = { icon, zIndexOffset: OBJECT_Z_INDEX_OFFSET };
  visualCache.set(key, visual);
  return visual;
}
