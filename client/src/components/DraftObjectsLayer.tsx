import { Marker } from 'react-leaflet';
import { OBJECT_PANE } from '../map/mapConfig';
import { createObjectVisual } from '../map/objectIconFactory';
import type { DraftObject } from '../state/interactionReducer';

interface DraftObjectsLayerProps {
  drafts: DraftObject[];
  selectedId: string | null;
}

export function DraftObjectsLayer({ drafts, selectedId }: DraftObjectsLayerProps) {
  return (
    <>
      {drafts.map((draft) => {
        const { icon, zIndexOffset } = createObjectVisual(
          draft.symbolType,
          draft.id === selectedId ? 'draftSelected' : 'draft',
        );
        return (
          <Marker
            key={draft.id}
            position={draft.position}
            icon={icon}
            zIndexOffset={zIndexOffset}
            pane={OBJECT_PANE}
            interactive={false}
            keyboard={false}
          />
        );
      })}
    </>
  );
}
