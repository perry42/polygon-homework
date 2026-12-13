import { API_BASE_URL } from '../config/env';
import type {
  CreateObjectDto,
  CreatedObjectsDto,
  CreatedPolygonsDto,
  CreatePolygonDto,
  LatLonTuple,
  MapDto,
  ObjectDto,
  PolygonDto,
  ProblemDetails,
} from '../types';
import { ApiError } from './ApiError';

async function readProblem(response: Response): Promise<ProblemDetails> {
  try {
    return (await response.json()) as ProblemDetails;
  } catch {
    return { title: response.statusText || undefined };
  }
}

async function send(path: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    throw new ApiError(0, {
      title: 'Network error',
      detail: 'Cannot reach the server. Check your connection and try again.',
    });
  }
  if (!response.ok) {
    throw new ApiError(response.status, await readProblem(response));
  }
  return response;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await send(path, init);
  return (await response.json()) as T;
}

async function requestNoContent(path: string, init?: RequestInit): Promise<void> {
  await send(path, init);
}

function requireItems<T extends { items: unknown }>(created: T): T {
  if (!Array.isArray(created.items)) {
    throw unexpectedResponse();
  }
  return created;
}

function postJson<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function unexpectedResponse(): ApiError {
  return new ApiError(502, {
    title: 'Unexpected server response',
    detail: 'The server returned data in an unexpected format.',
  });
}

function isLatLon(value: unknown): value is LatLonTuple {
  return Array.isArray(value) && value.length === 2 && value.every((n) => typeof n === 'number' && Number.isFinite(n));
}

function isRenderablePolygon(polygon: PolygonDto): boolean {
  return (
    Array.isArray(polygon.vertices) &&
    polygon.vertices.length >= 3 &&
    polygon.vertices.every(isLatLon) &&
    isLatLon(polygon.centroid) &&
    Array.isArray(polygon.bbox) &&
    isLatLon(polygon.bbox[0]) &&
    isLatLon(polygon.bbox[1])
  );
}

function isRenderableObject(object: ObjectDto): boolean {
  return isLatLon(object.position);
}

/**
 * Drops saved items the map layers cannot draw (missing or malformed geometry) so one bad record
 * cannot blank the whole map; the rest of the board still renders.
 */
function keepRenderable(map: MapDto): MapDto {
  const polygons = map.polygons.filter(isRenderablePolygon);
  const objects = map.objects.filter(isRenderableObject);
  const dropped = map.polygons.length - polygons.length + (map.objects.length - objects.length);
  if (dropped > 0) {
    console.warn(`Ignored ${String(dropped)} saved item(s) with unusable geometry.`);
    return { ...map, polygons, objects };
  }
  return map;
}

export async function getMap(signal?: AbortSignal): Promise<MapDto> {
  const map = await request<MapDto>('/api/map', { signal });
  if (typeof map.version !== 'string' || !Array.isArray(map.polygons) || !Array.isArray(map.objects)) {
    throw unexpectedResponse();
  }
  return keepRenderable(map);
}

export async function createPolygons(items: CreatePolygonDto[]): Promise<CreatedPolygonsDto> {
  return requireItems(await postJson<CreatedPolygonsDto>('/api/polygons', items));
}

export function deletePolygon(id: string): Promise<void> {
  return requestNoContent(`/api/polygons/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function deleteAllPolygons(): Promise<void> {
  return requestNoContent('/api/polygons', { method: 'DELETE' });
}

export async function createObjects(items: CreateObjectDto[]): Promise<CreatedObjectsDto> {
  return requireItems(await postJson<CreatedObjectsDto>('/api/objects', items));
}

export function deleteObject(id: string): Promise<void> {
  return requestNoContent(`/api/objects/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
