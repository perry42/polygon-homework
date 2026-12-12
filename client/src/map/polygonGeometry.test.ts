import { describe, expect, it } from 'vitest';
import { hasDistinctVertices, resolveDrawingClick } from './polygonGeometry';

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
