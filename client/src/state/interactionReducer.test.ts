import { describe, expect, it } from 'vitest';
import {
  initialInteractionState,
  interactionReducer,
  type InteractionAction,
  type InteractionState,
} from './interactionReducer';

function run(actions: InteractionAction[], from: InteractionState = initialInteractionState) {
  return actions.reduce(interactionReducer, from);
}

const point = (n: number): InteractionAction => ({ type: 'addVertex', point: [n, n] });
const drawing = (count: number) =>
  run([{ type: 'startPolygon' }, ...Array.from({ length: count }, (_, i) => point(i + 1))]);

describe('interactionReducer', () => {
  it('starts drawing from idle with an empty open draft', () => {
    const state = run([{ type: 'startPolygon' }]);

    expect(state.mode).toBe('drawingPolygon');
    expect(state.draftPolygon).toEqual({ vertices: [], closed: false });
  });

  it('adds vertices in order only while drawing', () => {
    expect(run([point(1)]).draftPolygon).toBeNull();
    expect(drawing(2).draftPolygon?.vertices).toEqual([
      [1, 1],
      [2, 2],
    ]);
  });

  it('undo removes the last vertex, then cancels drawing when empty', () => {
    const afterUndo = run([{ type: 'undo' }], drawing(2));
    expect(afterUndo.draftPolygon?.vertices).toEqual([[1, 1]]);

    const empty = run([{ type: 'undo' }, { type: 'undo' }], drawing(1));
    expect(empty.mode).toBe('idle');
    expect(empty.draftPolygon).toBeNull();
  });

  it('cancel discards the open draft and the name', () => {
    const state = run([{ type: 'setDraftName', name: 'Area' }, { type: 'cancelDrawing' }], drawing(2));

    expect(state.mode).toBe('idle');
    expect(state.draftPolygon).toBeNull();
    expect(state.draftName).toBe('');
  });

  it('closes with 3 or more vertices and returns to idle', () => {
    const state = run([{ type: 'closePolygon' }], drawing(3));

    expect(state.mode).toBe('idle');
    expect(state.draftPolygon?.closed).toBe(true);
    expect(state.draftPolygon?.vertices).toHaveLength(3);
  });

  it('rejects closing with only 2 vertices', () => {
    const before = drawing(2);

    expect(run([{ type: 'closePolygon' }], before)).toBe(before);
  });

  it('allows only one draft: Add is ignored while a closed draft exists', () => {
    const closed = run([{ type: 'closePolygon' }], drawing(3));

    expect(run([{ type: 'startPolygon' }], closed)).toBe(closed);
  });

  it('clearDraftPolygon discards a closed draft', () => {
    const state = run([{ type: 'closePolygon' }, { type: 'clearDraftPolygon' }], drawing(3));

    expect(state.draftPolygon).toBeNull();
    expect(state.mode).toBe('idle');
  });

  it('selects and deselects only in idle mode', () => {
    const feature = { type: 'polygon', id: 'p1' } as const;
    const selected = run([{ type: 'select', feature }]);
    expect(selected.selectedFeature).toEqual(feature);
    expect(run([{ type: 'deselect' }], selected).selectedFeature).toBeNull();

    const whileDrawing = run([{ type: 'select', feature }], drawing(1));
    expect(whileDrawing.selectedFeature).toBeNull();
  });

  it('starting to draw clears the selection (mode exclusivity)', () => {
    const state = run([
      { type: 'select', feature: { type: 'polygon', id: 'p1' } },
      { type: 'startPolygon' },
    ]);

    expect(state.mode).toBe('drawingPolygon');
    expect(state.selectedFeature).toBeNull();
  });
});
