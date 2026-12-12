import { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import { isFocusable, type FocusTarget } from '../map/tableRows';

export interface FocusRequest {
  target: FocusTarget;
  sequence: number;
}

const FIT_PADDING_PX = 40;
const FIT_MAX_ZOOM = 16;

export function MapFocusController({ request }: { request: FocusRequest | null }) {
  const map = useMap();

  useEffect(() => {
    if (!request || !isFocusable(request.target)) {
      return;
    }
    const { target } = request;
    if (target.kind === 'point') {
      map.flyTo(target.position, map.getZoom());
    } else {
      map.fitBounds(target.bounds, { padding: [FIT_PADDING_PX, FIT_PADDING_PX], maxZoom: FIT_MAX_ZOOM });
    }
  }, [request, map]);

  return null;
}
