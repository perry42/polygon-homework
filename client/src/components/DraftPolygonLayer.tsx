import { useMemo } from 'react';
import { CircleMarker, Polygon, Polyline } from 'react-leaflet';
import {
  draftPolygonStyle,
  draftVertexStyle,
  FIRST_VERTEX_RADIUS_PX,
  VERTEX_RADIUS_PX,
} from '../map/mapPalette';
import type { DraftPolygon } from '../state/interactionReducer';

interface DraftPolygonLayerProps {
  draft: DraftPolygon | null;
}

export function DraftPolygonLayer({ draft }: DraftPolygonLayerProps) {
  const styles = useMemo(() => ({ shape: draftPolygonStyle(), vertex: draftVertexStyle() }), []);

  if (!draft) {
    return null;
  }
  const { vertices, closed } = draft;

  return (
    <>
      {closed && <Polygon positions={vertices} pathOptions={styles.shape} interactive={false} />}
      {!closed && vertices.length >= 2 && (
        <Polyline positions={vertices} pathOptions={styles.shape} interactive={false} />
      )}
      {vertices.map((vertex, index) => (
        <CircleMarker
          key={`${index}-${vertex[0]}-${vertex[1]}`}
          center={vertex}
          radius={index === 0 ? FIRST_VERTEX_RADIUS_PX : VERTEX_RADIUS_PX}
          pathOptions={styles.vertex}
          interactive={false}
        />
      ))}
    </>
  );
}
