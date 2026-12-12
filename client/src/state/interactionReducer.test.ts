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

  describe('objects', () => {
    const place = (n: number): InteractionAction => ({ type: 'placeObject', id: `d${n}`, position: [n, n] });
    const placing = (count = 0) =>
      run([{ type: 'toggleObjectMode' }, ...Array.from({ length: count }, (_, i) => place(i + 1))]);

    it('toggles placing mode on and off', () => {
      expect(placing().mode).toBe('addingObject');
      expect(run([{ type: 'toggleObjectMode' }], placing()).mode).toBe('idle');
    });

    it('places drafts with the symbol selected at that moment and a trimmed name', () => {
      const state = run([
        { type: 'setObjectSymbol', symbol: 'jeep' },
        { type: 'setObjectName', name: '  Alpha ' },
        place(1),
        { type: 'setObjectSymbol', symbol: 'marker' },
        { type: 'setObjectName', name: '   ' },
        place(2),
      ], placing());

      expect(state.draftObjects.map(({ symbolType, name }) => [symbolType, name])).toEqual([
        ['jeep', 'Alpha'],
        ['marker', null],
      ]);
    });

    it('ignores placement outside placing mode', () => {
      expect(run([place(1)]).draftObjects).toEqual([]);
    });

    it('undo removes the last draft object and stays in placing mode', () => {
      const state = run([{ type: 'undo' }], placing(2));

      expect(state.draftObjects.map((draft) => draft.id)).toEqual(['d1']);
      expect(state.mode).toBe('addingObject');
    });

    it('undo with no drafts exits placing mode', () => {
      expect(run([{ type: 'undo' }], placing()).mode).toBe('idle');
    });

    it('caps drafts at 100', () => {
      const state = placing(101);

      expect(state.draftObjects).toHaveLength(100);
    });

    it('exit keeps drafts; clearDraftObjects empties them and the name', () => {
      const exited = run([{ type: 'exitObjectMode' }], placing(2));
      expect(exited.mode).toBe('idle');
      expect(exited.draftObjects).toHaveLength(2);

      const cleared = run([{ type: 'setObjectName', name: 'x' }, { type: 'clearDraftObjects' }], exited);
      expect(cleared.draftObjects).toEqual([]);
      expect(cleared.objectName).toBe('');
    });

    it('starting a polygon exits placing mode and keeps object drafts', () => {
      const state = run([{ type: 'startPolygon' }], placing(1));

      expect(state.mode).toBe('drawingPolygon');
      expect(state.draftObjects).toHaveLength(1);
    });

    it('ignores placing mode while a polygon is being drawn', () => {
      const before = drawing(2);

      expect(run([{ type: 'toggleObjectMode' }], before)).toBe(before);
    });

    it('does not select while placing and clears selection when entering placing', () => {
      const feature = { type: 'object', id: 'o1' } as const;
      expect(run([{ type: 'select', feature }], placing()).selectedFeature).toBeNull();
      const selected = run([{ type: 'select', feature }]);
      expect(run([{ type: 'toggleObjectMode' }], selected).selectedFeature).toBeNull();
    });
  });

  describe('table selection and drafts', () => {
    const polygonFeature = { type: 'polygon', id: 'p1' } as const;

    it('pruneSelection clears a saved selection whose id vanished after a refresh', () => {
      const selected = run([{ type: 'select', feature: polygonFeature }]);

      expect(run([{ type: 'pruneSelection', polygonIds: ['p2'], objectIds: [] }], selected).selectedFeature).toBeNull();
      expect(run([{ type: 'pruneSelection', polygonIds: ['p1'], objectIds: [] }], selected)).toBe(selected);
    });

    it('pruneSelection checks object ids for object selections and ignores draft selections', () => {
      const object = run([{ type: 'select', feature: { type: 'object', id: 'o1' } }]);
      expect(run([{ type: 'pruneSelection', polygonIds: ['o1'], objectIds: [] }], object).selectedFeature).toBeNull();
      expect(run([{ type: 'pruneSelection', polygonIds: [], objectIds: ['o1'] }], object).selectedFeature).not.toBeNull();
    });

    it('discardDraftObject removes only that draft and its selection', () => {
      const placed = run([
        { type: 'toggleObjectMode' },
        { type: 'placeObject', id: 'd1', position: [1, 1] },
        { type: 'placeObject', id: 'd2', position: [2, 2] },
        { type: 'exitObjectMode' },
        { type: 'select', feature: { type: 'draftObject', id: 'd1' } },
      ]);
      expect(placed.selectedFeature?.id).toBe('d1');

      const after = run([{ type: 'discardDraftObject', id: 'd1' }], placed);

      expect(after.draftObjects.map((draft) => draft.id)).toEqual(['d2']);
      expect(after.selectedFeature).toBeNull();
    });

    it('discarding a closed draft polygon clears its selection and keeps placing mode', () => {
      const closed = run([{ type: 'closePolygon' }, { type: 'select', feature: { type: 'draftPolygon', id: 'draft' } }], drawing(3));
      expect(closed.selectedFeature?.type).toBe('draftPolygon');

      const placing = run([{ type: 'toggleObjectMode' }], closed);
      const after = run([{ type: 'clearDraftPolygon' }], placing);

      expect(after.draftPolygon).toBeNull();
      expect(after.selectedFeature).toBeNull();
      expect(after.mode).toBe('addingObject');
    });

    it('clearing object drafts after a save drops a draft selection', () => {
      const state = run([
        { type: 'toggleObjectMode' },
        { type: 'placeObject', id: 'd1', position: [1, 1] },
        { type: 'exitObjectMode' },
        { type: 'select', feature: { type: 'draftObject', id: 'd1' } },
        { type: 'clearDraftObjects' },
      ]);

      expect(state.selectedFeature).toBeNull();
    });
  });
});
