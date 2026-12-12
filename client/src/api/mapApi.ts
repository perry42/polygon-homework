import { API_BASE_URL } from '../config/env';
import type {
  CreateObjectDto,
  CreatedObjectsDto,
  CreatedPolygonsDto,
  CreatePolygonDto,
  MapDto,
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
  } catch {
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

export async function getMap(): Promise<MapDto> {
  const map = await request<MapDto>('/api/map');
  if (typeof map.version !== 'string' || !Array.isArray(map.polygons) || !Array.isArray(map.objects)) {
    throw unexpectedResponse();
  }
  return map;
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
