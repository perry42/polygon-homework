import { useState } from 'react';
import { describeError } from './api/describeError';
import { ConfirmDialog } from './components/ConfirmDialog';
import { MapDataPanel } from './components/MapDataPanel';
import { MapPanel } from './components/MapPanel';
import { ObjectsPanel } from './components/ObjectsPanel';
import { PolygonPanel } from './components/PolygonPanel';
import { useEscapeKey } from './hooks/useEscapeKey';
import { useMapQuery } from './hooks/mapQuery';
import { usePolygonActions } from './hooks/usePolygonActions';
import { hasDistinctVertices } from './map/polygonGeometry';
import { useMapInteraction } from './state/useMapInteraction';
import type { PolygonDto } from './types';

const NO_POLYGONS: PolygonDto[] = [];

export function App() {
  const { state, dispatch } = useMapInteraction();
  const mapQuery = useMapQuery();
  const [confirmingDeleteAll, setConfirmingDeleteAll] = useState(false);

  const polygons = mapQuery.data?.polygons ?? NO_POLYGONS;
  const selectedPolygon =
    state.selectedFeature?.type === 'polygon'
      ? polygons.find((polygon) => polygon.id === state.selectedFeature?.id)
      : undefined;
  const actions = usePolygonActions({ state, dispatch, selectedPolygonId: selectedPolygon?.id ?? null });

  const draft = state.draftPolygon;
  const isDrawing = state.mode === 'drawingPolygon';
  const canSave = !!draft?.closed && hasDistinctVertices(draft.vertices);

  const cancelDrawing = () => { dispatch({ type: 'cancelDrawing' }); };
  useEscapeKey(isDrawing && !confirmingDeleteAll, cancelDrawing);

  return (
    <main className="app">
      <MapPanel
        mode={state.mode}
        polygons={polygons}
        draftPolygon={draft}
        selectedPolygonId={selectedPolygon?.id ?? null}
        isLoading={mapQuery.isPending}
        loadError={mapQuery.isError ? describeError(mapQuery.error) : null}
        onRetry={() => { void mapQuery.refetch(); }}
        onAddVertex={(point) => { dispatch({ type: 'addVertex', point }); }}
        onClosePolygon={() => { dispatch({ type: 'closePolygon' }); }}
        onUndo={() => { dispatch({ type: 'undo' }); }}
        onSelectPolygon={(id) => { dispatch({ type: 'select', feature: { type: 'polygon', id } }); }}
        onClearSelection={() => { dispatch({ type: 'deselect' }); }}
      />
      <div className="app__side">
        <PolygonPanel
          name={state.draftName}
          isDrawing={isDrawing}
          canAdd={state.mode === 'idle' && !draft}
          canSave={canSave}
          isSaving={actions.isSaving}
          canDelete={!!selectedPolygon && !actions.isDeleting}
          canDeleteAll={polygons.length > 0 && !actions.isDeleting && !isDrawing}
          onNameChange={(name) => { dispatch({ type: 'setDraftName', name }); }}
          onAdd={() => { dispatch({ type: 'startPolygon' }); }}
          onUndo={() => { dispatch({ type: 'undo' }); }}
          onCancel={cancelDrawing}
          onSave={actions.save}
          onDelete={actions.removeSelected}
          onDeleteAll={() => { setConfirmingDeleteAll(true); }}
        />
        <ObjectsPanel />
        <MapDataPanel />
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
