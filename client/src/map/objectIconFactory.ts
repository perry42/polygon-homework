import L from 'leaflet';
import type { SymbolType } from '../types';
import { GLYPHS } from './iconGlyphs';

export type ObjectIconState = 'saved' | 'draft';

export interface ObjectVisual {
  icon: L.DivIcon;
  zIndexOffset: number;
}

export const OBJECT_Z_INDEX_OFFSET = 1000;

function buildSvg(symbolType: SymbolType, state: ObjectIconState): string {
  const { size, ringCenter, shapes } = GLYPHS[symbolType];
  const [width, height] = size;
  const ring =
    state === 'draft'
      ? `<circle class="object-icon__ring" cx="${ringCenter[0]}" cy="${ringCenter[1]}" r="16" />`
      : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true" focusable="false">${ring}${shapes}</svg>`;
}

export function createObjectVisual(
  symbolType: SymbolType,
  state: ObjectIconState = 'saved',
): ObjectVisual {
  const { size, anchor } = GLYPHS[symbolType];
  const icon = L.divIcon({
    html: buildSvg(symbolType, state),
    className: `object-icon object-icon--${symbolType} object-icon--${state}`,
    iconSize: size,
    iconAnchor: anchor,
  });
  return { icon, zIndexOffset: OBJECT_Z_INDEX_OFFSET };
}
