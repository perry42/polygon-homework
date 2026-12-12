import type { DraftObject, DraftPolygon, SelectedFeature } from '../state/interactionReducer';
import { DRAFT_POLYGON_ID } from '../state/interactionReducer';
import type { BoundsTuple, LatLonTuple, ObjectDto, PolygonDto } from '../types';
import { boundsOf, polygonCentroid } from './polygonGeometry';
import { FALLBACK_SYMBOL, isSymbolType } from './symbolType';

export type TypeLabel = 'Polygon' | 'Marker' | 'Jeep';

export type FocusTarget =
  | { kind: 'point'; position: LatLonTuple }
  | { kind: 'bounds'; bounds: BoundsTuple };

export interface TableRow {
  key: string;
  feature: SelectedFeature;
  isDraft: boolean;
  name: string | null;
  typeLabel: TypeLabel;
  lat: number;
  lon: number;
  focus: FocusTarget;
}

export function featureKey(feature: SelectedFeature): string {
  return `${feature.type}:${feature.id}`;
}

function objectLabel(symbolType: string): TypeLabel {
  return (isSymbolType(symbolType) ? symbolType : FALLBACK_SYMBOL) === 'jeep' ? 'Jeep' : 'Marker';
}

function coordinateAt(tuple: readonly number[] | undefined, index: number): number {
  return tuple?.[index] ?? Number.NaN;
}

export function isFocusable(target: FocusTarget): boolean {
  if (target.kind === 'point') {
    return isFinitePair(target.position);
  }
  const bounds: unknown = target.bounds;
  return Array.isArray(bounds) && bounds.length === 2 && bounds.every(isFinitePair);
}

function isFinitePair(value: unknown): boolean {
  return Array.isArray(value) && value.length === 2 && value.every((n) => Number.isFinite(n));
}

function objectRow(
  feature: SelectedFeature,
  isDraft: boolean,
  object: { name: string | null; symbolType: string; position: LatLonTuple },
): TableRow {
  return {
    key: featureKey(feature),
    feature,
    isDraft,
    name: object.name,
    typeLabel: objectLabel(object.symbolType),
    lat: coordinateAt(object.position, 0),
    lon: coordinateAt(object.position, 1),
    focus: { kind: 'point', position: object.position },
  };
}

function savedPolygonRow(polygon: PolygonDto): TableRow {
  const feature: SelectedFeature = { type: 'polygon', id: polygon.id };
  return {
    key: featureKey(feature),
    feature,
    isDraft: false,
    name: polygon.name,
    typeLabel: 'Polygon',
    lat: coordinateAt(polygon.centroid, 0),
    lon: coordinateAt(polygon.centroid, 1),
    focus: { kind: 'bounds', bounds: polygon.bbox },
  };
}

function draftPolygonRow(draft: DraftPolygon, name: string): TableRow {
  const feature: SelectedFeature = { type: 'draftPolygon', id: DRAFT_POLYGON_ID };
  const [lat, lon] = polygonCentroid(draft.vertices);
  return {
    key: featureKey(feature),
    feature,
    isDraft: true,
    name: name.trim() === '' ? null : name.trim(),
    typeLabel: 'Polygon',
    lat,
    lon,
    focus: { kind: 'bounds', bounds: boundsOf(draft.vertices) },
  };
}

interface BuildRowsInput {
  polygons: PolygonDto[];
  objects: ObjectDto[];
  draftPolygon: DraftPolygon | null;
  draftPolygonName: string;
  draftObjects: DraftObject[];
}

export function buildTableRows(input: BuildRowsInput): TableRow[] {
  const saved = [
    ...input.polygons.map(savedPolygonRow),
    ...input.objects.map((object) => objectRow({ type: 'object', id: object.id }, false, object)),
  ];
  const drafts: TableRow[] = [];
  if (input.draftPolygon?.closed) {
    drafts.push(draftPolygonRow(input.draftPolygon, input.draftPolygonName));
  }
  input.draftObjects.forEach((draft) => {
    drafts.push(objectRow({ type: 'draftObject', id: draft.id }, true, draft));
  });
  return [...saved, ...drafts];
}
