import { describe, expect, it } from 'vitest';
import type { DraftObject } from '../state/interactionReducer';
import type { ObjectDto, PolygonDto } from '../types';
import { buildTableRows, isFocusable } from './tableRows';

const polygon: PolygonDto = {
  id: 'p1',
  name: 'Zone A',
  vertices: [[0, 0], [0, 2], [2, 0]],
  centroid: [0.6667, 0.6667],
  bbox: [[0, 0], [2, 2]],
  altitude: null,
  createdAt: '',
  updatedAt: '',
};
const object: ObjectDto = {
  id: 'o1',
  name: null,
  symbolType: 'jeep',
  position: [31.77, 35.21],
  altitude: null,
  createdAt: '',
  updatedAt: '',
};
const draftObject: DraftObject = { id: 'd1', symbolType: 'marker', name: null, position: [1, 1] };

describe('buildTableRows', () => {
  it('lists saved polygons then saved objects in server order, drafts last', () => {
    const rows = buildTableRows({
      polygons: [polygon],
      objects: [object],
      draftPolygon: { vertices: [[0, 0], [0, 4], [4, 0]], closed: true },
      draftPolygonName: ' Draft zone ',
      draftObjects: [draftObject],
    });

    expect(rows.map((row) => [row.key, row.isDraft, row.typeLabel])).toEqual([
      ['polygon:p1', false, 'Polygon'],
      ['object:o1', false, 'Jeep'],
      ['draftPolygon:draft', true, 'Polygon'],
      ['draftObject:d1', true, 'Marker'],
    ]);
    expect(rows[2]?.name).toBe('Draft zone');
  });

  it('uses the server centroid and bbox for saved polygons and the position for objects', () => {
    const [polygonRow, objectRow] = buildTableRows({
      polygons: [polygon],
      objects: [object],
      draftPolygon: null,
      draftPolygonName: '',
      draftObjects: [],
    });

    expect([polygonRow?.lat, polygonRow?.lon]).toEqual([0.6667, 0.6667]);
    expect(polygonRow?.focus).toEqual({ kind: 'bounds', bounds: polygon.bbox });
    expect([objectRow?.lat, objectRow?.lon]).toEqual([31.77, 35.21]);
    expect(objectRow?.focus).toEqual({ kind: 'point', position: [31.77, 35.21] });
  });

  it('omits an open polygon draft and derives bounds from the vertices of a closed one', () => {
    const open = buildTableRows({
      polygons: [], objects: [], draftPolygon: { vertices: [[0, 0]], closed: false }, draftPolygonName: '', draftObjects: [],
    });
    expect(open).toEqual([]);

    const [closed] = buildTableRows({
      polygons: [], objects: [], draftPolygon: { vertices: [[0, 0], [0, 4], [4, 0]], closed: true }, draftPolygonName: '', draftObjects: [],
    });
    expect(closed?.focus).toEqual({ kind: 'bounds', bounds: [[0, 0], [4, 4]] });
    expect(closed?.lat).toBeCloseTo(1.3333, 3);
    expect(closed?.lon).toBeCloseTo(1.3333, 3);
  });

  it('labels an unknown symbol type as Marker', () => {
    const [row] = buildTableRows({
      polygons: [],
      objects: [{ ...object, symbolType: 'tank' as ObjectDto['symbolType'] }],
      draftPolygon: null,
      draftPolygonName: '',
      draftObjects: [],
    });

    expect(row?.typeLabel).toBe('Marker');
  });

  it('does not throw for features with missing coordinates and marks them as not focusable', () => {
    const broken = { ...polygon, centroid: undefined, bbox: undefined } as unknown as PolygonDto;
    const brokenObject = { ...object, position: undefined } as unknown as ObjectDto;

    const rows = buildTableRows({
      polygons: [broken],
      objects: [brokenObject],
      draftPolygon: null,
      draftPolygonName: '',
      draftObjects: [],
    });

    expect(rows.map((row) => [Number.isNaN(row.lat), Number.isNaN(row.lon)])).toEqual([[true, true], [true, true]]);
    expect(rows.every((row) => !isFocusable(row.focus))).toBe(true);
  });
});

describe('isFocusable', () => {
  it('accepts finite points and bounds only', () => {
    expect(isFocusable({ kind: 'point', position: [1, 2] })).toBe(true);
    expect(isFocusable({ kind: 'point', position: [Number.NaN, 2] })).toBe(false);
    expect(isFocusable({ kind: 'bounds', bounds: [[0, 0], [1, 1]] })).toBe(true);
    expect(isFocusable({ kind: 'bounds', bounds: [[0, 0], [1, Number.POSITIVE_INFINITY]] })).toBe(false);
  });
});
