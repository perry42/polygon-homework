import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapDto } from '../types';
import { ApiError } from './ApiError';
import {
  createObjects,
  createPolygons,
  deleteAllPolygons,
  deleteObject,
  deletePolygon,
  getMap,
} from './mapApi';

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(status: number, body: unknown, contentType = 'application/json'): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': contentType } });
}

async function catchError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('Expected the promise to reject');
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe('mapApi', () => {
  it('returns parsed JSON on 200', async () => {
    const map: MapDto = { version: 'abc', polygons: [], objects: [] };
    fetchMock.mockResolvedValue(jsonResponse(200, map));

    await expect(getMap()).resolves.toEqual(map);
    expect(fetchMock).toHaveBeenCalledWith('http://localhost:5080/api/map', { signal: undefined });
  });

  it('posts a JSON array and returns the 201 body', async () => {
    const created = { version: 'v2', items: [] };
    fetchMock.mockResolvedValue(jsonResponse(201, created));

    const result = await createObjects([{ symbolType: 'jeep', position: [31.77, 35.21] }]);

    expect(result).toEqual(created);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('http://localhost:5080/api/objects');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(init?.body).toBe(JSON.stringify([{ symbolType: 'jeep', position: [31.77, 35.21] }]));
  });

  it('throws ApiError with parsed ProblemDetails on 400', async () => {
    const problem = {
      title: 'One or more validation errors occurred.',
      status: 400,
      detail: 'Request validation failed.',
      errors: { '[0].vertices': ['A polygon needs at least 3 distinct vertices.'] },
    };
    fetchMock.mockResolvedValue(jsonResponse(400, problem, 'application/problem+json'));

    const error = await catchError(createPolygons([{ vertices: [] }]));

    expect(error).toBeInstanceOf(ApiError);
    const apiError = error as ApiError;
    expect(apiError.status).toBe(400);
    expect(apiError.title).toBe(problem.title);
    expect(apiError.detail).toBe(problem.detail);
    expect(apiError.errors).toEqual(problem.errors);
  });

  it('throws ApiError with the Not Found title on 404', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(404, { title: 'Not Found', status: 404 }, 'application/problem+json'),
    );

    const error = await catchError(deletePolygon('675800aa11bb22cc33dd44ee'));

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(404);
    expect((error as ApiError).title).toBe('Not Found');
    expect((error as ApiError).errors).toBeUndefined();
  });

  it('falls back to a generic title when the error body is not JSON', async () => {
    fetchMock.mockResolvedValue(new Response('<html>bad gateway</html>', { status: 502 }));

    const error = await catchError(getMap());

    expect((error as ApiError).status).toBe(502);
    expect((error as ApiError).title).toBe('Request failed (502)');
  });

  it('wraps a network failure in an ApiError with status 0', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    const error = await catchError(getMap());

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(0);
    expect((error as ApiError).title).toBe('Network error');
    expect((error as ApiError).detail).toContain('Cannot reach the server');
  });

  it('passes the abort signal to fetch and rethrows an abort instead of calling it a network error', async () => {
    const controller = new AbortController();
    fetchMock.mockRejectedValue(new DOMException('Aborted', 'AbortError'));

    const error = await catchError(getMap(controller.signal));

    expect(fetchMock).toHaveBeenCalledWith('http://localhost:5080/api/map', { signal: controller.signal });
    expect(error).toBeInstanceOf(DOMException);
    expect((error as DOMException).name).toBe('AbortError');
  });

  it('drops saved items with unusable geometry and keeps the rest', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const goodPolygon = {
      id: 'p1', name: null, vertices: [[0, 0], [0, 1], [1, 1]], centroid: [0.3, 0.6],
      bbox: [[0, 0], [1, 1]], altitude: null, createdAt: 't', updatedAt: 't',
    };
    const goodObject = { id: 'o1', name: null, symbolType: 'jeep', position: [1, 2], altitude: null, createdAt: 't', updatedAt: 't' };
    fetchMock.mockResolvedValue(
      jsonResponse(200, {
        version: 'v',
        polygons: [goodPolygon, { ...goodPolygon, id: 'p2', vertices: [[0, 0]] }, { ...goodPolygon, id: 'p3', centroid: null }],
        objects: [goodObject, { ...goodObject, id: 'o2', position: null }],
      }),
    );

    const map = await getMap();

    expect(map.polygons.map((p) => p.id)).toEqual(['p1']);
    expect(map.objects.map((o) => o.id)).toEqual(['o1']);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it('posts polygons to /api/polygons as an array', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { version: 'v3', items: [] }));
    const vertices: [number, number][] = [
      [32.08, 34.78],
      [32.09, 34.8],
      [32.07, 34.81],
    ];

    await createPolygons([{ name: null, vertices }]);

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('http://localhost:5080/api/polygons');
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(JSON.stringify([{ name: null, vertices }]));
  });

  it('deletes a polygon by encoded id', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await deletePolygon('675800aa11bb22cc33dd44ee');

    expect(fetchMock).toHaveBeenCalledWith('http://localhost:5080/api/polygons/675800aa11bb22cc33dd44ee', {
      method: 'DELETE',
    });
  });

  it.each([
    ['missing polygons', { version: 'v', objects: [] }],
    ['objects not an array', { version: 'v', polygons: [], objects: {} }],
    ['numeric version', { version: 3, polygons: [], objects: [] }],
  ])('rejects a malformed map payload: %s', async (_, body) => {
    fetchMock.mockResolvedValue(jsonResponse(200, body));

    const error = await catchError(getMap());

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(502);
    expect((error as ApiError).title).toBe('Unexpected server response');
  });

  it('rejects a create response whose items are not an array', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { version: 'v9', items: null }));

    const error = await catchError(createObjects([{ symbolType: 'marker', position: [1, 1] }]));

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).title).toBe('Unexpected server response');
  });

  it('resolves with undefined on 204 without parsing a body', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await expect(deleteObject('675800aa11bb22cc33dd44ef')).resolves.toBeUndefined();
    await expect(deleteAllPolygons()).resolves.toBeUndefined();
    expect(fetchMock.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      ['http://localhost:5080/api/objects/675800aa11bb22cc33dd44ef', 'DELETE'],
      ['http://localhost:5080/api/polygons', 'DELETE'],
    ]);
  });
});
