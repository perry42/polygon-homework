import { Panel } from './Panel';

export function ObjectsPanel() {
  return (
    <Panel id="objects-panel" title="Objects">
      <div className="button-row">
        <label className="field">
          <span className="field__label">Symbol</span>
          <select className="select" defaultValue="marker" disabled>
            <option value="marker">Marker</option>
            <option value="jeep">Jeep</option>
          </select>
        </label>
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
      </div>
    </Panel>
  );
}
