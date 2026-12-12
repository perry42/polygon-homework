import { useEffect, useMemo, useRef, useState } from 'react';
import { describeError } from './api/describeError';
import { ConfirmDialog } from './components/ConfirmDialog';
import { MapDataPanel } from './components/MapDataPanel';
import { MapPanel } from './components/MapPanel';
import { ObjectsPanel } from './components/ObjectsPanel';
import { PolygonPanel } from './components/PolygonPanel';
import { useUnsavedChangesWarning } from './hooks/useUnsavedChangesWarning';
import { useEscapeKey } from './hooks/useEscapeKey';
import { useMapQuery } from './hooks/mapQuery';
import { useObjectActions } from './hooks/useObjectActions';
import { usePolygonActions } from './hooks/usePolygonActions';
import { hasDistinctVertices } from './map/polygonGeometry';
import { buildTableRows, featureKey, type TableRow } from './map/tableRows';
import type { FocusRequest } from './components/MapFocusController';
import { useMapInteraction } from './state/useMapInteraction';
import type { ObjectDto, PolygonDto } from './types';

const NO_POLYGONS: PolygonDto[] = [];
const NO_OBJECTS: ObjectDto[] = [];

export function App() {
  const { state, dispatch } = useMapInteraction();
  const mapQuery = useMapQuery();
  const [confirmingDeleteAll, setConfirmingDeleteAll] = useState(false);

  const polygons = mapQuery.data?.polygons ?? NO_POLYGONS;
  const selectedPolygon =
    state.selectedFeature?.type === 'polygon'
      ? polygons.find((polygon) => polygon.id === state.selectedFeature?.id)
      : undefined;
  const objects = mapQuery.data?.objects ?? NO_OBJECTS;
  const selectedObject =
    state.selectedFeature?.type === 'object'
      ? objects.find((object) => object.id === state.selectedFeature?.id)
      : undefined;
  const actions = usePolygonActions({ state, dispatch, selectedPolygonId: selectedPolygon?.id ?? null });
  const objectActions = useObjectActions({ state, dispatch, selectedObjectId: selectedObject?.id ?? null });
  const nextDraftId = useRef(1);
  const focusSequence = useRef(0);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);

  const mapData = mapQuery.data;
  useEffect(() => {
    if (mapData) {
      dispatch({
        type: 'pruneSelection',
        polygonIds: mapData.polygons.map((polygon) => polygon.id),
        objectIds: mapData.objects.map((object) => object.id),
      });
    }
  }, [mapData, dispatch]);

  const rows = useMemo(
    () =>
      buildTableRows({
        polygons,
        objects,
        draftPolygon: state.draftPolygon,
        draftPolygonName: state.draftName,
        draftObjects: state.draftObjects,
      }),
    [polygons, objects, state.draftPolygon, state.draftName, state.draftObjects],
  );
  const selectedKey = state.selectedFeature ? featureKey(state.selectedFeature) : null;

  const selectRow = (row: TableRow) => {
    dispatch({ type: 'select', feature: row.feature });
    focusSequence.current += 1;
    setFocusRequest({ target: row.focus, sequence: focusSequence.current });
  };
  const discardDraft = (row: TableRow) => {
    if (row.feature.type === 'draftObject') {
      dispatch({ type: 'discardDraftObject', id: row.feature.id });
    } else {
      dispatch({ type: 'clearDraftPolygon' });
    }
  };

  const draft = state.draftPolygon;
  const isDrawing = state.mode === 'drawingPolygon';
  const canSave = !!draft?.closed && hasDistinctVertices(draft.vertices);

  const isPlacing = state.mode === 'addingObject';
  useUnsavedChangesWarning(state.draftObjects.length > 0 || (draft?.vertices.length ?? 0) > 0);

  const cancelDrawing = () => { dispatch({ type: 'cancelDrawing' }); };
  useEscapeKey((isDrawing || isPlacing) && !confirmingDeleteAll, () => {
    dispatch({ type: isDrawing ? 'cancelDrawing' : 'exitObjectMode' });
  });

  return (
    <main className="app">
      <MapPanel
        mode={state.mode}
        polygons={polygons}
        objects={objects}
        draftObjects={state.draftObjects}
        draftPolygon={draft}
        selectedPolygonId={selectedPolygon?.id ?? null}
        selectedObjectId={selectedObject?.id ?? null}
        selectedDraftObjectId={state.selectedFeature?.type === 'draftObject' ? state.selectedFeature.id : null}
        isDraftPolygonSelected={state.selectedFeature?.type === 'draftPolygon'}
        focusRequest={focusRequest}
        isLoading={mapQuery.isPending}
        loadError={mapQuery.isError && !mapData ? describeError(mapQuery.error) : null}
        onRetry={() => { void mapQuery.refetch(); }}
        onAddVertex={(point) => { dispatch({ type: 'addVertex', point }); }}
        onClosePolygon={() => { dispatch({ type: 'closePolygon' }); }}
        onPlaceObject={(position) => {
          dispatch({ type: 'placeObject', id: `draft-${nextDraftId.current++}`, position });
        }}
        onUndo={() => { dispatch({ type: 'undo' }); }}
        onSelectPolygon={(id) => { dispatch({ type: 'select', feature: { type: 'polygon', id } }); }}
        onSelectObject={(id) => { dispatch({ type: 'select', feature: { type: 'object', id } }); }}
        onClearSelection={() => { dispatch({ type: 'deselect' }); }}
      />
      <div className="app__side">
        <PolygonPanel
          name={state.draftName}
          isDrawing={isDrawing}
          canAdd={!isDrawing && !draft}
          canSave={canSave}
          isSaving={actions.isSaving}
          canDelete={!!selectedPolygon && !actions.isDeleting}
          canDeleteAll={polygons.length > 0 && !actions.isDeleting && state.mode === 'idle'}
          onNameChange={(name) => { dispatch({ type: 'setDraftName', name }); }}
          onAdd={() => { dispatch({ type: 'startPolygon' }); }}
          onUndo={() => { dispatch({ type: 'undo' }); }}
          onCancel={cancelDrawing}
          onSave={actions.save}
          onDelete={actions.removeSelected}
          onDeleteAll={() => { setConfirmingDeleteAll(true); }}
        />
        <ObjectsPanel
          symbol={state.objectSymbol}
          name={state.objectName}
          isPlacing={isPlacing}
          canTogglePlacing={!isDrawing}
          draftCount={state.draftObjects.length}
          isSaving={objectActions.isSaving}
          canDelete={!!selectedObject && !objectActions.isDeleting}
          onSymbolChange={(symbol) => { dispatch({ type: 'setObjectSymbol', symbol }); }}
          onNameChange={(name) => { dispatch({ type: 'setObjectName', name }); }}
          onTogglePlacing={() => { dispatch({ type: 'toggleObjectMode' }); }}
          onSave={objectActions.save}
          onDelete={objectActions.removeSelected}
        />
        <MapDataPanel
          rows={rows}
          selectedKey={selectedKey}
          isLoading={mapQuery.isPending}
          hasSyncProblem={mapQuery.isRefetchError}
          onSelectRow={selectRow}
          onDiscardDraft={discardDraft}
        />
      </div>
      {confirmingDeleteAll && (
        <ConfirmDialog
          title="Delete all polygons?"
          message="This removes every saved polygon. Objects are not affected."
          confirmLabel="Delete all"
          onCancel={() => { setConfirmingDeleteAll(false); }}
          onConfirm={() => {
            setConfirmingDeleteAll(false);
            actions.removeAll();
          }}
        />
      )}
    </main>
  );
}
