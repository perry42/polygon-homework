import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App shell', () => {
  it('renders the four regions', () => {
    render(<App />);

    expect(screen.getByRole('region', { name: 'Map' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Polygon' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Objects' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Map Data' })).toBeInTheDocument();
  });

  it('shows the Polygon buttons, all disabled', () => {
    render(<App />);
    const panel = within(screen.getByRole('region', { name: 'Polygon' }));

    const names = panel.getAllByRole('button').map((button) => button.textContent);
    expect(names).toEqual(['Add', 'Save', 'Delete', 'Delete All']);
    panel.getAllByRole('button').forEach((button) => {
      expect(button).toBeDisabled();
    });
  });

  it('shows the Objects select and buttons, all disabled', () => {
    render(<App />);
    const panel = within(screen.getByRole('region', { name: 'Objects' }));

    const select = panel.getByRole('combobox', { name: 'Symbol' });
    expect(select).toBeDisabled();
    expect(within(select).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Marker',
      'Jeep',
    ]);
    expect(panel.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Add',
      'Save',
      'Delete',
    ]);
    panel.getAllByRole('button').forEach((button) => {
      expect(button).toBeDisabled();
    });
  });

  it('shows the Map Data headers and the empty state', () => {
    render(<App />);
    const panel = within(screen.getByRole('region', { name: 'Map Data' }));

    expect(panel.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Object',
      'Lat',
      'Lon',
    ]);
    expect(panel.getByText(/Nothing on the map yet/)).toBeInTheDocument();
  });

  it('starts the cursor readout at --', () => {
    render(<App />);

    expect(screen.getByRole('status', { name: 'Cursor position' })).toHaveTextContent('--');
  });
});
