import { MAX_DRAFT_OBJECTS, NAME_MAX_LENGTH } from '../config/limits';
import type { SymbolType } from '../types';
import { Panel } from './Panel';

interface ObjectsPanelProps {
  symbol: SymbolType;
  name: string;
  isPlacing: boolean;
  canTogglePlacing: boolean;
  draftCount: number;
  isSaving: boolean;
  canDelete: boolean;
  onSymbolChange: (symbol: SymbolType) => void;
  onNameChange: (name: string) => void;
  onTogglePlacing: () => void;
  onSave: () => void;
  onDelete: () => void;
}

function toSymbolType(value: string): SymbolType {
  return value === 'jeep' ? 'jeep' : 'marker';
}

export function ObjectsPanel(props: ObjectsPanelProps) {
  const { symbol, name, isPlacing, canTogglePlacing, draftCount, isSaving, canDelete } = props;
  const atLimit = draftCount >= MAX_DRAFT_OBJECTS;
  return (
    <Panel id="objects-panel" title="Objects">
      <div className="button-row button-row--spaced">
        <label className="field">
          <span className="field__label">Symbol</span>
          <select
            className="select"
            value={symbol}
            onChange={(event) => { props.onSymbolChange(toSymbolType(event.target.value)); }}
          >
            <option value="marker">Marker</option>
            <option value="jeep">Jeep</option>
          </select>
        </label>
        <label className="field field--grow">
          <span className="field__label">Name (optional)</span>
          <input
            type="text"
            className="input"
            value={name}
            maxLength={NAME_MAX_LENGTH}
            onChange={(event) => { props.onNameChange(event.target.value); }}
          />
        </label>
      </div>
      <div className="button-row">
        <button
          type="button"
          className="btn btn--primary"
          aria-pressed={isPlacing}
          disabled={!canTogglePlacing}
          title={canTogglePlacing ? undefined : 'Finish or cancel the polygon first'}
          onClick={props.onTogglePlacing}
        >
          Add
        </button>
        <button
          type="button"
          className={`btn btn--primary${isSaving ? ' btn--busy' : ''}`}
          disabled={draftCount === 0 || isSaving}
          aria-busy={isSaving}
          onClick={props.onSave}
        >
          Save
        </button>
        <span className="button-row__spacer" />
        <button type="button" className="btn btn--destructive" disabled={!canDelete} onClick={props.onDelete}>
          Delete
        </button>
      </div>
      {isPlacing && (
        <p className="visually-hidden" role="status">
          Click the map to place a {symbol}.
        </p>
      )}
      {atLimit && (
        <p className="panel__hint" role="status">
          Limit of {MAX_DRAFT_OBJECTS} unsaved objects reached. Save before adding more.
        </p>
      )}
    </Panel>
  );
}
