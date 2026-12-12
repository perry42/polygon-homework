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

function postJson<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export function getMap(): Promise<MapDto> {
  return request<MapDto>('/api/map');
}

export function createPolygons(items: CreatePolygonDto[]): Promise<CreatedPolygonsDto> {
  return postJson<CreatedPolygonsDto>('/api/polygons', items);
}

export function deletePolygon(id: string): Promise<void> {
  return requestNoContent(`/api/polygons/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function deleteAllPolygons(): Promise<void> {
  return requestNoContent('/api/polygons', { method: 'DELETE' });
}

export function createObjects(items: CreateObjectDto[]): Promise<CreatedObjectsDto> {
  return postJson<CreatedObjectsDto>('/api/objects', items);
}

export function deleteObject(id: string): Promise<void> {
  return requestNoContent(`/api/objects/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
