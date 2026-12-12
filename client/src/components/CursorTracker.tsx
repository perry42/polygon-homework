import { useMapEvents } from 'react-leaflet';
import type { LatLonTuple } from '../types';

interface CursorTrackerProps {
  onChange: (position: LatLonTuple | null) => void;
}

export function CursorTracker({ onChange }: CursorTrackerProps) {
  useMapEvents({
    mousemove(event) {
      const { lat, lng } = event.latlng.wrap();
      onChange([lat, lng]);
    },
    mouseout() {
      onChange(null);
    },
  });
  return null;
}
