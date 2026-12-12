export type LatLonTuple = [lat: number, lon: number];

export type BoundsTuple = [southWest: LatLonTuple, northEast: LatLonTuple];

export type SymbolType = 'marker' | 'jeep';

export interface PolygonDto {
  id: string;
  name: string | null;
  vertices: LatLonTuple[];
  centroid: LatLonTuple;
  bbox: BoundsTuple;
  altitude: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ObjectDto {
  id: string;
  name: string | null;
  symbolType: SymbolType;
  position: LatLonTuple;
  altitude: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface MapDto {
  version: string;
  polygons: PolygonDto[];
  objects: ObjectDto[];
}

export interface CreatePolygonDto {
  name?: string | null;
  vertices: LatLonTuple[];
  altitude?: number | null;
}

export interface CreateObjectDto {
  name?: string | null;
  symbolType: SymbolType;
  position: LatLonTuple;
  altitude?: number | null;
}

export interface CreatedPolygonsDto {
  version: string;
  items: PolygonDto[];
}

export interface CreatedObjectsDto {
  version: string;
  items: ObjectDto[];
}

export type ValidationErrors = Record<string, string[]>;

export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  traceId?: string;
  errors?: ValidationErrors;
}
