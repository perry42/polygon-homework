import { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import { isFocusable, type FocusTarget } from '../map/tableRows';

export interface FocusRequest {
  target: FocusTarget;
  sequence: number;
}

const FIT_PADDING_PX = 40;
const FIT_MAX_ZOOM = 16;
const POINT_MIN_ZOOM = 15;
const FLY_DURATION_S = 0.8;

export function MapFocusController({ request }: { request: FocusRequest | null }) {
  const map = useMap();

  useEffect(() => {
    if (!request || !isFocusable(request.target)) {
      return;
    }
    const { target } = request;
    if (target.kind === 'point') {
      map.flyTo(target.position, Math.max(map.getZoom(), POINT_MIN_ZOOM), { duration: FLY_DURATION_S });
    } else {
      map.flyToBounds(target.bounds, {
        padding: [FIT_PADDING_PX, FIT_PADDING_PX],
        maxZoom: FIT_MAX_ZOOM,
        duration: FLY_DURATION_S,
      });
    }
  }, [request, map]);

  return null;
}
