import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PolygonPanel } from './PolygonPanel';

function renderPanel(overrides: Partial<Parameters<typeof PolygonPanel>[0]> = {}) {
  const props = {
    name: '',
    isDrawing: false,
    canAdd: true,
    canSave: false,
    isSaving: false,
    canDelete: false,
    canDeleteAll: false,
    onNameChange: vi.fn(),
    onAdd: vi.fn(),
    onUndo: vi.fn(),
    onCancel: vi.fn(),
    onSave: vi.fn(),
    onDelete: vi.fn(),
    onDeleteAll: vi.fn(),
    ...overrides,
  };
  render(<PolygonPanel {...props} />);
  return props;
}

describe('PolygonPanel', () => {
  it('disables Save without a savable draft and enables it with one', () => {
    renderPanel();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('enables Save for a closed draft and calls onSave', async () => {
    const props = renderPanel({ canSave: true });

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(props.onSave).toHaveBeenCalledOnce();
  });

  it('disables Save while saving', () => {
    renderPanel({ canSave: true, isSaving: true });

    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('disables Add while a draft exists and Undo/Cancel when not drawing', () => {
    renderPanel({ canAdd: false });

    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });

  it('limits the name to 100 characters', () => {
    renderPanel();

    expect(screen.getByLabelText('Name (optional)')).toHaveAttribute('maxlength', '100');
  });

  it('announces how to draw only while drawing', () => {
    renderPanel({ isDrawing: true });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Click the map to add vertices; click the first vertex to close.',
    );
  });

  it('has no drawing announcement when idle', () => {
    renderPanel();

    expect(screen.queryByRole('status')).toBeNull();
  });
});
