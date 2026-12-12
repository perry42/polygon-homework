import { useState } from 'react';
import { MapContainer, Pane, TileLayer } from 'react-leaflet';
import {
  INITIAL_CENTER,
  INITIAL_ZOOM,
  OBJECT_PANE,
  POLYGON_PANE,
  TILE_ATTRIBUTION,
  TILE_URL,
} from '../map/mapConfig';
import type { LatLonTuple } from '../types';
import { CursorReadout } from './CursorReadout';
import { CursorTracker } from './CursorTracker';

const POLYGON_PANE_Z_INDEX = 410;
const OBJECT_PANE_Z_INDEX = 450;

export function MapPanel() {
  const [cursor, setCursor] = useState<LatLonTuple | null>(null);

  return (
    <section className="panel map-panel" aria-label="Map">
      <MapContainer
        className="map"
        center={INITIAL_CENTER}
        zoom={INITIAL_ZOOM}
        scrollWheelZoom
      >
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
        <Pane name={POLYGON_PANE} style={{ zIndex: POLYGON_PANE_Z_INDEX }} />
        <Pane name={OBJECT_PANE} style={{ zIndex: OBJECT_PANE_Z_INDEX }} />
        <CursorTracker onChange={setCursor} />
      </MapContainer>
      <CursorReadout position={cursor} />
    </section>
  );
}
