import { describe, expect, it } from 'vitest';
import { boundsOf, hasDistinctVertices, nearestWorldCopy, polygonCentroid, resolveDrawingClick } from './polygonGeometry';

const first = { x: 100, y: 100 };

describe('resolveDrawingClick', () => {
  it('closes when 3+ vertices exist and the click is within 10 px of the first', () => {
    expect(resolveDrawingClick(3, first, { x: 106, y: 108 })).toBe('close');
  });

  it('adds a vertex when the click is 30 px away', () => {
    expect(resolveDrawingClick(3, first, { x: 130, y: 100 })).toBe('addVertex');
  });

  it('does not close with only 2 vertices', () => {
    expect(resolveDrawingClick(2, first, { x: 100, y: 100 })).toBe('addVertex');
  });

  it('adds a vertex when there is no first vertex yet', () => {
    expect(resolveDrawingClick(0, null, { x: 5, y: 5 })).toBe('addVertex');
  });
});

describe('hasDistinctVertices', () => {
  it('needs at least 3 distinct coordinates', () => {
    expect(hasDistinctVertices([[1, 1], [1, 1], [2, 2]])).toBe(false);
    expect(hasDistinctVertices([[1, 1], [2, 2], [3, 1]])).toBe(true);
  });
});

describe('boundsOf', () => {
  it('returns [[south, west], [north, east]]', () => {
    expect(boundsOf([[1, 5], [3, 2], [2, 4]])).toEqual([[1, 2], [3, 5]]);
  });
});

describe('polygonCentroid', () => {
  it('computes the area-weighted centroid as [lat, lon]', () => {
    const [lat, lon] = polygonCentroid([[0, 0], [0, 6], [3, 0]]);

    expect(lat).toBeCloseTo(1, 6);
    expect(lon).toBeCloseTo(2, 6);
  });

  it('falls back to the bbox centre for collinear points', () => {
    expect(polygonCentroid([[0, 0], [1, 1], [2, 2]])).toEqual([1, 1]);
  });
});

describe('nearestWorldCopy', () => {
  it('shifts a longitude to the world copy closest to the reference', () => {
    expect(nearestWorldCopy(-170, 190)).toBe(190);
    expect(nearestWorldCopy(170, -190)).toBe(-190);
    expect(nearestWorldCopy(34.8, 40)).toBe(34.8);
    expect(nearestWorldCopy(34.8, 400)).toBe(394.8);
  });
});
