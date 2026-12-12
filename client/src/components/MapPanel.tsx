import { useState } from 'react';
import { AttributionControl, MapContainer, Pane, TileLayer } from 'react-leaflet';
import {
  INITIAL_CENTER,
  INITIAL_ZOOM,
  OBJECT_PANE,
  POLYGON_PANE,
  TILE_ATTRIBUTION,
  TILE_URL,
} from '../map/mapConfig';
import type { DraftObject, DraftPolygon, InteractionMode } from '../state/interactionReducer';
import type { LatLonTuple, ObjectDto, PolygonDto } from '../types';
import { CursorReadout } from './CursorReadout';
import { CursorTracker } from './CursorTracker';
import { DraftObjectsLayer } from './DraftObjectsLayer';
import { DraftPolygonLayer } from './DraftPolygonLayer';
import { MapFocusController, type FocusRequest } from './MapFocusController';
import { MapInteractionController } from './MapInteractionController';
import { MapStatusBanner } from './MapStatusBanner';
import { SavedObjectsLayer } from './SavedObjectsLayer';
import { SavedPolygonsLayer } from './SavedPolygonsLayer';

const POLYGON_PANE_Z_INDEX = 410;
const OBJECT_PANE_Z_INDEX = 450;

interface MapPanelProps {
  mode: InteractionMode;
  polygons: PolygonDto[];
  objects: ObjectDto[];
  draftObjects: DraftObject[];
  draftPolygon: DraftPolygon | null;
  selectedPolygonId: string | null;
  selectedObjectId: string | null;
  selectedDraftObjectId: string | null;
  isDraftPolygonSelected: boolean;
  focusRequest: FocusRequest | null;
  isLoading: boolean;
  loadError: string | null;
  onRetry: () => void;
  onAddVertex: (point: LatLonTuple) => void;
  onClosePolygon: () => void;
  onPlaceObject: (point: LatLonTuple) => void;
  onUndo: () => void;
  onSelectPolygon: (id: string) => void;
  onSelectObject: (id: string) => void;
  onClearSelection: () => void;
}

export function MapPanel(props: MapPanelProps) {
  const [cursor, setCursor] = useState<LatLonTuple | null>(null);
  const { mode, draftPolygon } = props;

  return (
    <section className="panel map-panel" aria-label="Map">
      <MapContainer
        className={`map${mode === 'idle' ? '' : ' map--drawing'}`}
        center={INITIAL_CENTER}
        zoom={INITIAL_ZOOM}
        scrollWheelZoom
        doubleClickZoom={false}
        attributionControl={false}
      >
        <AttributionControl prefix={false} />
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
        <Pane name={POLYGON_PANE} style={{ zIndex: POLYGON_PANE_Z_INDEX }}>
          <SavedPolygonsLayer
            polygons={props.polygons}
            selectedId={props.selectedPolygonId}
            canSelect={mode === 'idle'}
            onSelect={props.onSelectPolygon}
          />
          <DraftPolygonLayer draft={draftPolygon} selected={props.isDraftPolygonSelected} />
        </Pane>
        <Pane name={OBJECT_PANE} style={{ zIndex: OBJECT_PANE_Z_INDEX }}>
          <SavedObjectsLayer
            objects={props.objects}
            selectedId={props.selectedObjectId}
            canSelect={mode === 'idle'}
            onSelect={props.onSelectObject}
          />
          <DraftObjectsLayer drafts={props.draftObjects} selectedId={props.selectedDraftObjectId} />
        </Pane>
        <CursorTracker onChange={setCursor} />
        <MapFocusController request={props.focusRequest} />
        <MapInteractionController
          mode={mode}
          vertices={draftPolygon?.vertices ?? []}
          onAddVertex={props.onAddVertex}
          onClosePolygon={props.onClosePolygon}
          onPlaceObject={props.onPlaceObject}
          onUndo={props.onUndo}
          onBackgroundClick={props.onClearSelection}
        />
      </MapContainer>
      <CursorReadout position={cursor} />
      <MapStatusBanner isLoading={props.isLoading} errorMessage={props.loadError} onRetry={props.onRetry} />
    </section>
  );
}
