import { useEffect, useRef } from 'react';
import { formatCoordinate } from '../map/formatCoordinate';
import type { TableRow } from '../map/tableRows';
import { Panel } from './Panel';

const TABLE_DECIMALS = 6;

interface MapDataPanelProps {
  rows: TableRow[];
  selectedKey: string | null;
  isLoading: boolean;
  hasSyncProblem: boolean;
  onSelectRow: (row: TableRow) => void;
  onDiscardDraft: (row: TableRow) => void;
}

export function MapDataPanel({
  rows,
  selectedKey,
  isLoading,
  hasSyncProblem,
  onSelectRow,
  onDiscardDraft,
}: MapDataPanelProps) {
  const rowElements = useRef(new Map<string, HTMLTableRowElement>());

  useEffect(() => {
    if (selectedKey) {
      rowElements.current.get(selectedKey)?.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedKey]);

  const status = hasSyncProblem ? (
    <span className="sync-problem" role="status">
      Sync problem
    </span>
  ) : null;
  const emptyMessage = isLoading
    ? 'Loading map data...'
    : 'Nothing on the map yet. Add a polygon or an object.';

  return (
    <Panel id="map-data-panel" title="Map Data" className="panel--fill" status={status}>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Object</th>
              <th scope="col" className="data-table__num">
                Lat
              </th>
              <th scope="col" className="data-table__num">
                Lon
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const isSelected = row.key === selectedKey;
              const classes = ['data-row', row.isDraft && 'data-row--draft', isSelected && 'data-row--selected'];
              return (
                <tr
                  key={row.key}
                  ref={(element) => {
                    if (element) {
                      rowElements.current.set(row.key, element);
                    } else {
                      rowElements.current.delete(row.key);
                    }
                  }}
                  className={classes.filter(Boolean).join(' ')}
                  aria-current={isSelected ? 'true' : undefined}
                  onClick={() => { onSelectRow(row); }}
                >
                  <td className="data-table__object">
                    <div className="data-row__object">
                      <button type="button" className="row-select">
                        {row.name && (
                          <span className="row-select__name" title={row.name}>
                            {row.name}
                          </span>
                        )}
                        <span className={`row-select__type${row.name ? '' : ' row-select__type--only'}`}>
                          {row.typeLabel}
                        </span>
                        {row.isDraft && <span className="row-select__draft" title="Draft (Unsaved)">Draft (Unsaved)</span>}
                      </button>
                      {row.isDraft && (
                        <button
                          type="button"
                          className="row-discard"
                          aria-label="Discard draft"
                          onClick={(event) => {
                            event.stopPropagation();
                            onDiscardDraft(row);
                          }}
                        >
                          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">
                            <path d="M2.5 2.5 L9.5 9.5 M9.5 2.5 L2.5 9.5" fill="none" />
                          </svg>
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="data-table__num">{formatCoordinate(row.lat, TABLE_DECIMALS)}</td>
                  <td className="data-table__num">{formatCoordinate(row.lon, TABLE_DECIMALS)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && <p className="empty-state">{emptyMessage}</p>}
      </div>
    </Panel>
  );
}
