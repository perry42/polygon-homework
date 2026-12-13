import type { BoundsTuple, LatLonTuple } from '../types';

export interface ScreenPoint {
  x: number;
  y: number;
}

export type DrawingClickOutcome = 'close' | 'addVertex';

export const CLOSE_RADIUS_PX = 10;
export const MIN_POLYGON_VERTICES = 3;

export function isWithinPixels(a: ScreenPoint, b: ScreenPoint, radius: number): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) <= radius;
}

export function resolveDrawingClick(
  vertexCount: number,
  firstVertexPoint: ScreenPoint | null,
  click: ScreenPoint,
  radius: number = CLOSE_RADIUS_PX,
): DrawingClickOutcome {
  const canClose = vertexCount >= MIN_POLYGON_VERTICES && firstVertexPoint !== null;
  return canClose && isWithinPixels(firstVertexPoint, click, radius) ? 'close' : 'addVertex';
}

export function hasDistinctVertices(vertices: LatLonTuple[], minimum: number = MIN_POLYGON_VERTICES): boolean {
  return new Set(vertices.map(([lat, lon]) => `${lat},${lon}`)).size >= minimum;
}

export function boundsOf(vertices: LatLonTuple[]): BoundsTuple {
  const lats = vertices.map(([lat]) => lat);
  const lons = vertices.map(([, lon]) => lon);
  return [
    [Math.min(...lats), Math.min(...lons)],
    [Math.max(...lats), Math.max(...lons)],
  ];
}

const DEGENERATE_AREA = 1e-12;

export function polygonCentroid(vertices: LatLonTuple[]): LatLonTuple {
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  vertices.forEach(([lat, lon], index) => {
    const [nextLat, nextLon] = vertices[(index + 1) % vertices.length] ?? [lat, lon];
    const cross = lon * nextLat - nextLon * lat;
    area2 += cross;
    cx += (lon + nextLon) * cross;
    cy += (lat + nextLat) * cross;
  });
  if (Math.abs(area2 / 2) < DEGENERATE_AREA) {
    const [[south, west], [north, east]] = boundsOf(vertices);
    return [(south + north) / 2, (west + east) / 2];
  }
  return [cy / (3 * area2), cx / (3 * area2)];
}

const WORLD_WIDTH_DEGREES = 360;

export function nearestWorldCopy(lon: number, referenceLon: number): number {
  return lon + WORLD_WIDTH_DEGREES * Math.round((referenceLon - lon) / WORLD_WIDTH_DEGREES);
}
