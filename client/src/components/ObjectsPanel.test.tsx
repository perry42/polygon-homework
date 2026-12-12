import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ObjectsPanel } from './ObjectsPanel';

function renderPanel(overrides: Partial<Parameters<typeof ObjectsPanel>[0]> = {}) {
  const props = {
    symbol: 'marker' as const,
    name: '',
    isPlacing: false,
    canTogglePlacing: true,
    draftCount: 0,
    isSaving: false,
    canDelete: false,
    onSymbolChange: vi.fn(),
    onNameChange: vi.fn(),
    onTogglePlacing: vi.fn(),
    onSave: vi.fn(),
    onDelete: vi.fn(),
    ...overrides,
  };
  render(<ObjectsPanel {...props} />);
  return props;
}

describe('ObjectsPanel', () => {
  it('offers Marker and Jeep, defaulting to the given symbol', () => {
    renderPanel();

    const select = screen.getByRole('combobox', { name: 'Symbol' });
    expect(select).toHaveValue('marker');
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Marker', 'Jeep']);
  });

  it('reports the chosen symbol', async () => {
    const props = renderPanel();

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Symbol' }), 'jeep');

    expect(props.onSymbolChange).toHaveBeenCalledWith('jeep');
  });

  it('shows the pressed state of Add', () => {
    renderPanel({ isPlacing: true });

    expect(screen.getByRole('button', { name: 'Add' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('disables Save without drafts or while saving, enables it with drafts', () => {
    renderPanel({ draftCount: 0 });
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('enables Save with drafts and shows the limit hint at 100', () => {
    renderPanel({ draftCount: 100 });

    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    expect(screen.getByRole('status')).toHaveTextContent('Limit of 100 unsaved objects reached');
  });

  it('disables Save while saving and Delete without a selected object', () => {
    renderPanel({ draftCount: 2, isSaving: true });

    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
  });

  it('limits the name to 100 characters', () => {
    renderPanel();

    expect(screen.getByLabelText('Name (optional)')).toHaveAttribute('maxlength', '100');
  });

  it('disables Add with an explanation while a polygon is being drawn', () => {
    renderPanel({ canTogglePlacing: false });

    const add = screen.getByRole('button', { name: 'Add' });
    expect(add).toBeDisabled();
    expect(add).toHaveAttribute('title', 'Finish or cancel the polygon first');
  });

  it('announces how to place an object only while placing', () => {
    renderPanel({ isPlacing: true, symbol: 'jeep' });

    expect(screen.getByRole('status')).toHaveTextContent('Click the map to place a jeep.');
  });

  it('has no placing announcement when idle', () => {
    renderPanel();

    expect(screen.queryByRole('status')).toBeNull();
  });
});
