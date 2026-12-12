import { Panel } from './Panel';

export function MapDataPanel() {
  return (
    <Panel id="map-data-panel" title="Map Data" className="panel--fill">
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
        </table>
        <p className="empty-state">Nothing on the map yet. Add a polygon or an object.</p>
      </div>
    </Panel>
  );
}
