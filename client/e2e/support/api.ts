import { expect, type APIRequestContext } from '@playwright/test';
import { API_URL } from './env';

export interface PolygonDto {
  id: string;
  name: string | null;
  vertices: [number, number][];
  centroid: [number, number];
  bbox: [[number, number], [number, number]];
  altitude: number | null;
}

export interface ObjectDto {
  id: string;
  name: string | null;
  symbolType: string;
  position: [number, number];
  altitude: number | null;
}

export interface MapDto {
  version: string;
  polygons: PolygonDto[];
  objects: ObjectDto[];
}

export async function getMap(request: APIRequestContext): Promise<MapDto> {
  const response = await request.get(`${API_URL}/api/map`);
  expect(response.status()).toBe(200);
  return (await response.json()) as MapDto;
}

export async function resetBoard(request: APIRequestContext): Promise<void> {
  const before = await getMap(request);
  for (const object of before.objects) {
    expect([204, 404]).toContain((await request.delete(`${API_URL}/api/objects/${object.id}`)).status());
  }
  expect([200, 204]).toContain((await request.delete(`${API_URL}/api/polygons`)).status());
  const after = await getMap(request);
  expect(after.polygons).toHaveLength(0);
  expect(after.objects).toHaveLength(0);
}

export async function createJeep(request: APIRequestContext, position: [number, number], name: string): Promise<ObjectDto> {
  const response = await request.post(`${API_URL}/api/objects`, {
    data: [{ name, symbolType: 'jeep', position }],
  });
  expect(response.status()).toBe(201);
  const body = (await response.json()) as { items: ObjectDto[] };
  const [created] = body.items;
  if (!created) {
    throw new Error('Server returned no created object.');
  }
  return created;
}

export function required<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`Expected ${what} to exist.`);
  }
  return value;
}
