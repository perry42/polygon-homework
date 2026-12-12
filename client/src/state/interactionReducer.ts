import { MIN_POLYGON_VERTICES } from '../map/polygonGeometry';
import type { LatLonTuple, SymbolType } from '../types';

export type InteractionMode = 'idle' | 'drawingPolygon' | 'addingObject';

export interface DraftPolygon {
  vertices: LatLonTuple[];
  closed: boolean;
}

export interface DraftObject {
  id: string;
  symbolType: SymbolType;
  position: LatLonTuple;
}

export interface SelectedFeature {
  type: 'polygon' | 'object';
  id: string;
}

export interface InteractionState {
  mode: InteractionMode;
  draftPolygon: DraftPolygon | null;
  draftName: string;
  draftObjects: DraftObject[];
  selectedFeature: SelectedFeature | null;
}

export type InteractionAction =
  | { type: 'startPolygon' }
  | { type: 'addVertex'; point: LatLonTuple }
  | { type: 'closePolygon' }
  | { type: 'undo' }
  | { type: 'cancelDrawing' }
  | { type: 'clearDraftPolygon' }
  | { type: 'setDraftName'; name: string }
  | { type: 'select'; feature: SelectedFeature }
  | { type: 'deselect' };

export const initialInteractionState: InteractionState = {
  mode: 'idle',
  draftPolygon: null,
  draftName: '',
  draftObjects: [],
  selectedFeature: null,
};

function discardPolygonDraft(state: InteractionState): InteractionState {
  return { ...state, mode: 'idle', draftPolygon: null, draftName: '' };
}

export function interactionReducer(
  state: InteractionState,
  action: InteractionAction,
): InteractionState {
  switch (action.type) {
    case 'startPolygon':
      if (state.mode !== 'idle' || state.draftPolygon) {
        return state;
      }
      return {
        ...state,
        mode: 'drawingPolygon',
        draftPolygon: { vertices: [], closed: false },
        selectedFeature: null,
      };
    case 'addVertex':
      if (state.mode !== 'drawingPolygon' || !state.draftPolygon) {
        return state;
      }
      return {
        ...state,
        draftPolygon: {
          ...state.draftPolygon,
          vertices: [...state.draftPolygon.vertices, action.point],
        },
      };
    case 'closePolygon':
      if (
        state.mode !== 'drawingPolygon' ||
        !state.draftPolygon ||
        state.draftPolygon.vertices.length < MIN_POLYGON_VERTICES
      ) {
        return state;
      }
      return { ...state, mode: 'idle', draftPolygon: { ...state.draftPolygon, closed: true } };
    case 'undo':
      if (state.mode !== 'drawingPolygon' || !state.draftPolygon) {
        return state;
      }
      if (state.draftPolygon.vertices.length === 0) {
        return discardPolygonDraft(state);
      }
      return {
        ...state,
        draftPolygon: {
          ...state.draftPolygon,
          vertices: state.draftPolygon.vertices.slice(0, -1),
        },
      };
    case 'cancelDrawing':
      return state.mode === 'drawingPolygon' ? discardPolygonDraft(state) : state;
    case 'clearDraftPolygon':
      return discardPolygonDraft(state);
    case 'setDraftName':
      return { ...state, draftName: action.name };
    case 'select':
      return state.mode === 'idle' ? { ...state, selectedFeature: action.feature } : state;
    case 'deselect':
      return state.selectedFeature ? { ...state, selectedFeature: null } : state;
  }
}
