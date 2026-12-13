import L from 'leaflet';
import { useMap, useMapEvents } from 'react-leaflet';
import { nearestWorldCopy, resolveDrawingClick } from '../map/polygonGeometry';
import type { InteractionMode } from '../state/interactionReducer';
import type { LatLonTuple } from '../types';

interface MapInteractionControllerProps {
  mode: InteractionMode;
  vertices: LatLonTuple[];
  onAddVertex: (point: LatLonTuple) => void;
  onClosePolygon: () => void;
  onPlaceObject: (point: LatLonTuple) => void;
  onUndo: () => void;
  onBackgroundClick: () => void;
}

export function MapInteractionController({
  mode,
  vertices,
  onAddVertex,
  onClosePolygon,
  onPlaceObject,
  onUndo,
  onBackgroundClick,
}: MapInteractionControllerProps) {
  const map = useMap();

  useMapEvents({
    click(event) {
      const { lat, lng } = event.latlng.wrap();
      if (mode === 'drawingPolygon') {
        const first = vertices[0];
        const firstPoint = first
          ? map.latLngToContainerPoint([first[0], nearestWorldCopy(first[1], event.latlng.lng)])
          : null;
        const outcome = resolveDrawingClick(vertices.length, firstPoint, event.containerPoint);
        if (outcome === 'close') {
          onClosePolygon();
        } else {
          onAddVertex([lat, lng]);
        }
      } else if (mode === 'addingObject') {
        onPlaceObject([lat, lng]);
      } else {
        onBackgroundClick();
      }
    },
    contextmenu(event) {
      L.DomEvent.preventDefault(event.originalEvent);
      if (mode !== 'idle') {
        onUndo();
      }
    },
  });

  return null;
}
