import { MAX_DRAFT_OBJECTS } from '../config/limits';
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
  name: string | null;
  position: LatLonTuple;
}

export type SelectedFeatureType = 'polygon' | 'object' | 'draftPolygon' | 'draftObject';

export interface SelectedFeature {
  type: SelectedFeatureType;
  id: string;
}

export const DRAFT_POLYGON_ID = 'draft';

export interface InteractionState {
  mode: InteractionMode;
  draftPolygon: DraftPolygon | null;
  draftName: string;
  draftObjects: DraftObject[];
  objectSymbol: SymbolType;
  objectName: string;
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
  | { type: 'toggleObjectMode' }
  | { type: 'placeObject'; id: string; position: LatLonTuple }
  | { type: 'exitObjectMode' }
  | { type: 'clearDraftObjects' }
  | { type: 'setObjectSymbol'; symbol: SymbolType }
  | { type: 'setObjectName'; name: string }
  | { type: 'discardDraftObject'; id: string }
  | { type: 'pruneSelection'; polygonIds: string[]; objectIds: string[] }
  | { type: 'select'; feature: SelectedFeature }
  | { type: 'deselect' };

export const initialInteractionState: InteractionState = {
  mode: 'idle',
  draftPolygon: null,
  draftName: '',
  draftObjects: [],
  objectSymbol: 'marker',
  objectName: '',
  selectedFeature: null,
};

function discardPolygonDraft(state: InteractionState): InteractionState {
  return {
    ...state,
    mode: state.mode === 'drawingPolygon' ? 'idle' : state.mode,
    draftPolygon: null,
    draftName: '',
  };
}

function isSelectionStale(state: InteractionState): boolean {
  const selected = state.selectedFeature;
  if (selected?.type === 'draftPolygon') {
    return !state.draftPolygon?.closed;
  }
  if (selected?.type === 'draftObject') {
    return !state.draftObjects.some((draft) => draft.id === selected.id);
  }
  return false;
}

export function interactionReducer(
  state: InteractionState,
  action: InteractionAction,
): InteractionState {
  const next = reduce(state, action);
  return isSelectionStale(next) ? { ...next, selectedFeature: null } : next;
}

function reduce(state: InteractionState, action: InteractionAction): InteractionState {
  switch (action.type) {
    case 'startPolygon':
      if (state.mode === 'drawingPolygon' || state.draftPolygon) {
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
      if (state.mode === 'addingObject') {
        return state.draftObjects.length === 0
          ? { ...state, mode: 'idle' }
          : { ...state, draftObjects: state.draftObjects.slice(0, -1) };
      }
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
    case 'toggleObjectMode': {
      if (state.mode === 'addingObject') {
        return { ...state, mode: 'idle' };
      }
      if (state.mode === 'drawingPolygon') {
        return state;
      }
      return { ...state, mode: 'addingObject', selectedFeature: null };
    }
    case 'placeObject': {
      if (state.mode !== 'addingObject' || state.draftObjects.length >= MAX_DRAFT_OBJECTS) {
        return state;
      }
      const name = state.objectName.trim();
      const draft: DraftObject = {
        id: action.id,
        symbolType: state.objectSymbol,
        name: name === '' ? null : name,
        position: action.position,
      };
      return { ...state, draftObjects: [...state.draftObjects, draft] };
    }
    case 'exitObjectMode':
      return state.mode === 'addingObject' ? { ...state, mode: 'idle' } : state;
    case 'clearDraftObjects':
      return { ...state, draftObjects: [], objectName: '' };
    case 'setObjectSymbol':
      return { ...state, objectSymbol: action.symbol };
    case 'setObjectName':
      return { ...state, objectName: action.name };
    case 'discardDraftObject':
      return { ...state, draftObjects: state.draftObjects.filter((draft) => draft.id !== action.id) };
    case 'pruneSelection': {
      const selected = state.selectedFeature;
      const ids = selected?.type === 'polygon' ? action.polygonIds : selected?.type === 'object' ? action.objectIds : null;
      return selected && ids && !ids.includes(selected.id) ? { ...state, selectedFeature: null } : state;
    }
    case 'select':
      return state.mode === 'idle' ? { ...state, selectedFeature: action.feature } : state;
    case 'deselect':
      return state.selectedFeature ? { ...state, selectedFeature: null } : state;
  }
}
