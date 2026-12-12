import type { PathOptions } from 'leaflet';

function readToken(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export const VERTEX_RADIUS_PX = 5;
export const FIRST_VERTEX_RADIUS_PX = 7;

export function savedPolygonStyle(): PathOptions {
  return { color: readToken('--color-accent'), weight: 2, fillColor: readToken('--color-accent'), fillOpacity: 0.18 };
}

export function selectedPolygonStyle(): PathOptions {
  return { ...savedPolygonStyle(), weight: 3 };
}

export function selectedRingStyle(): PathOptions {
  return { color: readToken('--color-selected'), weight: 9, opacity: 0.35, fill: false };
}

export function draftPolygonStyle(): PathOptions {
  return {
    color: readToken('--color-draft'),
    weight: 2,
    dashArray: '6 6',
    fillColor: readToken('--color-draft'),
    fillOpacity: 0.1,
  };
}

export function draftVertexStyle(): PathOptions {
  const draft = readToken('--color-draft');
  return { color: readToken('--color-bg'), weight: 1.5, fillColor: draft, fillOpacity: 1 };
}

export function draftFirstVertexStyle(): PathOptions {
  return { ...draftVertexStyle(), className: 'draft-vertex--first' };
}
