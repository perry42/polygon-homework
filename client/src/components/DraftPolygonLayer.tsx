import { useMemo } from 'react';
import { CircleMarker, Polygon, Polyline } from 'react-leaflet';
import {
  draftFirstVertexStyle,
  draftPolygonStyle,
  selectedRingStyle,
  draftVertexStyle,
  FIRST_VERTEX_RADIUS_PX,
  VERTEX_RADIUS_PX,
} from '../map/mapPalette';
import type { DraftPolygon } from '../state/interactionReducer';

interface DraftPolygonLayerProps {
  draft: DraftPolygon | null;
  selected: boolean;
}

export function DraftPolygonLayer({ draft, selected }: DraftPolygonLayerProps) {
  const styles = useMemo(
    () => ({ shape: draftPolygonStyle(), vertex: draftVertexStyle(), firstVertex: draftFirstVertexStyle(), ring: selectedRingStyle() }),
    [],
  );

  if (!draft) {
    return null;
  }
  const { vertices, closed } = draft;

  return (
    <>
      {closed && selected && <Polygon positions={vertices} pathOptions={styles.ring} interactive={false} />}
      {closed && <Polygon positions={vertices} pathOptions={styles.shape} interactive={false} />}
      {!closed && vertices.length >= 2 && (
        <Polyline positions={vertices} pathOptions={styles.shape} interactive={false} />
      )}
      {vertices.map((vertex, index) => (
        <CircleMarker
          key={`${index}-${vertex[0]}-${vertex[1]}`}
          center={vertex}
          radius={index === 0 ? FIRST_VERTEX_RADIUS_PX : VERTEX_RADIUS_PX}
          pathOptions={index === 0 ? styles.firstVertex : styles.vertex}
          interactive={index === 0 && !closed}
        />
      ))}
    </>
  );
}
