import type { LatLonTuple } from '../types';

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
