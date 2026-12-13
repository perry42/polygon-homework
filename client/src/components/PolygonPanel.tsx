import { NAME_MAX_LENGTH } from '../config/limits';
import { Panel } from './Panel';

interface PolygonPanelProps {
  name: string;
  isDrawing: boolean;
  canAdd: boolean;
  canSave: boolean;
  isSaving: boolean;
  canDelete: boolean;
  canDeleteAll: boolean;
  onNameChange: (name: string) => void;
  onAdd: () => void;
  onUndo: () => void;
  onCancel: () => void;
  onSave: () => void;
  onDelete: () => void;
  onDeleteAll: () => void;
}

export function PolygonPanel(props: PolygonPanelProps) {
  const { name, isDrawing, canAdd, canSave, isSaving, canDelete, canDeleteAll } = props;
  return (
    <Panel id="polygon-panel" title="Polygon">
      <div className="button-row button-row--spaced">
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
        <button type="button" className="btn btn--secondary" disabled={!isDrawing} onClick={props.onUndo}>
          Undo
        </button>
        <button type="button" className="btn btn--secondary" disabled={!isDrawing} onClick={props.onCancel}>
          Cancel
        </button>
      </div>
      <div className="button-row">
        <button type="button" className="btn btn--primary" disabled={!canAdd} onClick={props.onAdd}>
          Add
        </button>
        <button
          type="button"
          className={`btn btn--primary${isSaving ? ' btn--busy' : ''}`}
          disabled={!canSave || isSaving}
          aria-busy={isSaving}
          onClick={props.onSave}
        >
          Save
        </button>
        <span className="button-row__spacer" />
        <button type="button" className="btn btn--destructive" disabled={!canDelete} onClick={props.onDelete}>
          Delete
        </button>
        <button type="button" className="btn btn--destructive btn--destructive-quiet" disabled={!canDeleteAll} onClick={props.onDeleteAll}>
          Delete All
        </button>
      </div>
      {isDrawing && (
        <p className="visually-hidden" role="status">
          Click the map to add vertices; click the first vertex to close.
        </p>
      )}
    </Panel>
  );
}
