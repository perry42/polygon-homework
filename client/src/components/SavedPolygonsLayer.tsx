import L from 'leaflet';
import { Fragment, useMemo } from 'react';
import { Polygon } from 'react-leaflet';
import { savedPolygonStyle, selectedPolygonStyle, selectedRingStyle } from '../map/mapPalette';
import type { PolygonDto } from '../types';

interface SavedPolygonsLayerProps {
  polygons: PolygonDto[];
  selectedId: string | null;
  canSelect: boolean;
  onSelect: (id: string) => void;
}

export function SavedPolygonsLayer({ polygons, selectedId, canSelect, onSelect }: SavedPolygonsLayerProps) {
  const styles = useMemo(
    () => ({ saved: savedPolygonStyle(), selected: selectedPolygonStyle(), ring: selectedRingStyle() }),
    [],
  );

  return (
    <>
      {polygons.map((polygon) => {
        const isSelected = polygon.id === selectedId;
        return (
          <Fragment key={polygon.id}>
            {isSelected && <Polygon positions={polygon.vertices} pathOptions={styles.ring} interactive={false} />}
            <Polygon
              positions={polygon.vertices}
              pathOptions={isSelected ? styles.selected : styles.saved}
              eventHandlers={{
                click: (event) => {
                  if (canSelect) {
                    L.DomEvent.stopPropagation(event);
                    onSelect(polygon.id);
                  }
                },
              }}
            />
          </Fragment>
        );
      })}
    </>
  );
}
