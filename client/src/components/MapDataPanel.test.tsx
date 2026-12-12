import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { TableRow } from '../map/tableRows';
import { MapDataPanel } from './MapDataPanel';

const polygonRow: TableRow = {
  key: 'polygon:p1',
  feature: { type: 'polygon', id: 'p1' },
  isDraft: false,
  name: 'Zone A',
  typeLabel: 'Polygon',
  lat: 32.08,
  lon: 34.7967,
  focus: { kind: 'bounds', bounds: [[32.07, 34.78], [32.09, 34.81]] },
};
const objectRow: TableRow = {
  key: 'object:o1',
  feature: { type: 'object', id: 'o1' },
  isDraft: false,
  name: null,
  typeLabel: 'Jeep',
  lat: 31.77,
  lon: 35.21,
  focus: { kind: 'point', position: [31.77, 35.21] },
};
const draftRow: TableRow = {
  key: 'draftObject:d1',
  feature: { type: 'draftObject', id: 'd1' },
  isDraft: true,
  name: null,
  typeLabel: 'Marker',
  lat: 1.5,
  lon: 2.5,
  focus: { kind: 'point', position: [1.5, 2.5] },
};

function renderPanel(overrides: Partial<Parameters<typeof MapDataPanel>[0]> = {}) {
  const props = {
    rows: [polygonRow, objectRow, draftRow],
    selectedKey: null,
    isLoading: false,
    hasSyncProblem: false,
    onSelectRow: vi.fn(),
    onDiscardDraft: vi.fn(),
    ...overrides,
  };
  render(<MapDataPanel {...props} />);
  return props;
}

describe('MapDataPanel', () => {
  it('renders saved rows with name, type label and 6-decimal coordinates', () => {
    renderPanel();
    const [, polygon, object] = screen.getAllByRole('row');

    expect(polygon).toHaveTextContent('Zone A');
    expect(polygon).toHaveTextContent('Polygon');
    expect(polygon).toHaveTextContent('32.080000');
    expect(polygon).toHaveTextContent('34.796700');
    expect(object).toHaveTextContent('Jeep');
    expect(object).not.toHaveTextContent('Draft (Unsaved)');
    expect(within(object as HTMLElement).queryByRole('button', { name: 'Discard draft' })).toBeNull();
  });

  it('marks draft rows with the label and a Discard draft button', () => {
    renderPanel();
    const draft = screen.getAllByRole('row')[3] as HTMLElement;

    expect(draft).toHaveTextContent('Draft (Unsaved)');
    expect(draft).toHaveTextContent('1.500000');
    expect(within(draft).getByRole('button', { name: 'Discard draft' })).toBeInTheDocument();
  });

  it('discarding calls only onDiscardDraft, not row selection', async () => {
    const props = renderPanel();

    await userEvent.click(screen.getByRole('button', { name: 'Discard draft' }));

    expect(props.onDiscardDraft).toHaveBeenCalledWith(draftRow);
    expect(props.onSelectRow).not.toHaveBeenCalled();
  });

  it('selects a row on click and via the keyboard', async () => {
    const props = renderPanel();

    await userEvent.click(screen.getByText('Zone A'));
    expect(props.onSelectRow).toHaveBeenLastCalledWith(polygonRow);

    screen.getAllByRole('button', { name: /Jeep/ })[0]?.focus();
    await userEvent.keyboard('{Enter}');
    expect(props.onSelectRow).toHaveBeenLastCalledWith(objectRow);
  });

  it('flags the selected row', () => {
    renderPanel({ selectedKey: 'object:o1' });

    expect(screen.getAllByRole('row')[2]).toHaveAttribute('aria-current', 'true');
    expect(screen.getAllByRole('row')[1]).not.toHaveAttribute('aria-current');
  });

  it('shows loading and empty states', () => {
    renderPanel({ rows: [], isLoading: true });
    expect(screen.getByText('Loading map data...')).toBeInTheDocument();
  });

  it('shows the empty message when loaded without rows', () => {
    renderPanel({ rows: [] });

    expect(screen.getByText(/Nothing on the map yet/)).toBeInTheDocument();
  });

  it('shows a Sync problem indicator only when asked', () => {
    renderPanel({ hasSyncProblem: true });

    expect(screen.getByRole('status')).toHaveTextContent('Sync problem');
  });
});
