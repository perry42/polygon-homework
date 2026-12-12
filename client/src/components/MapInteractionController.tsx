import L from 'leaflet';
import { useMap, useMapEvents } from 'react-leaflet';
import { resolveDrawingClick } from '../map/polygonGeometry';
import type { InteractionMode } from '../state/interactionReducer';
import type { LatLonTuple } from '../types';

interface MapInteractionControllerProps {
  mode: InteractionMode;
  vertices: LatLonTuple[];
  onAddVertex: (point: LatLonTuple) => void;
  onClosePolygon: () => void;
  onUndo: () => void;
  onBackgroundClick: () => void;
}

export function MapInteractionController({
  mode,
  vertices,
  onAddVertex,
  onClosePolygon,
  onUndo,
  onBackgroundClick,
}: MapInteractionControllerProps) {
  const map = useMap();

  useMapEvents({
    click(event) {
      if (mode === 'drawingPolygon') {
        const first = vertices[0];
        const firstPoint = first ? map.latLngToContainerPoint(first) : null;
        const outcome = resolveDrawingClick(vertices.length, firstPoint, event.containerPoint);
        if (outcome === 'close') {
          onClosePolygon();
        } else {
          onAddVertex([event.latlng.lat, event.latlng.lng]);
        }
      } else if (mode === 'idle') {
        onBackgroundClick();
      }
    },
    contextmenu(event) {
      L.DomEvent.preventDefault(event.originalEvent);
      if (mode === 'drawingPolygon') {
        onUndo();
      }
    },
  });

  return null;
}
