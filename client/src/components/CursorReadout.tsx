import { formatCoordinate } from '../map/formatCoordinate';
import type { LatLonTuple } from '../types';

interface CursorReadoutProps {
  position: LatLonTuple | null;
}

const READOUT_DECIMALS = 5;

export function CursorReadout({ position }: CursorReadoutProps) {
  return (
    <div className="cursor-readout" role="status" aria-label="Cursor position">
      {position ? (
        <>
          <span className="cursor-readout__label">Lat</span> {formatCoordinate(position[0], READOUT_DECIMALS)}
          {'  '}
          <span className="cursor-readout__label">Lon</span> {formatCoordinate(position[1], READOUT_DECIMALS)}
        </>
      ) : (
        '--'
      )}
    </div>
  );
}
