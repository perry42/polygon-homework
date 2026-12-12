import { Panel } from './Panel';

export function PolygonPanel() {
  return (
    <Panel id="polygon-panel" title="Polygon">
      <div className="button-row">
        <button type="button" className="btn btn--primary" disabled>
          Add
        </button>
        <button type="button" className="btn btn--primary" disabled>
          Save
        </button>
        <span className="button-row__spacer" />
        <button type="button" className="btn btn--destructive" disabled>
          Delete
        </button>
        <button type="button" className="btn btn--destructive" disabled>
          Delete All
        </button>
      </div>
    </Panel>
  );
}
