import L from 'leaflet';
import { Marker } from 'react-leaflet';
import { OBJECT_PANE } from '../map/mapConfig';
import { createObjectVisual } from '../map/objectIconFactory';
import type { ObjectDto } from '../types';

interface SavedObjectsLayerProps {
  objects: ObjectDto[];
  selectedId: string | null;
  canSelect: boolean;
  onSelect: (id: string) => void;
}

export function SavedObjectsLayer({ objects, selectedId, canSelect, onSelect }: SavedObjectsLayerProps) {
  return (
    <>
      {objects.map((object) => {
        const { icon, zIndexOffset } = createObjectVisual(
          object.symbolType,
          object.id === selectedId ? 'selected' : 'saved',
        );
        return (
          <Marker
            key={object.id}
            position={object.position}
            icon={icon}
            zIndexOffset={zIndexOffset}
            pane={OBJECT_PANE}
            bubblingMouseEvents
            eventHandlers={{
              click: (event) => {
                if (canSelect) {
                  L.DomEvent.stopPropagation(event);
                  onSelect(object.id);
                }
              },
            }}
          />
        );
      })}
    </>
  );
}
