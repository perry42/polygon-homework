import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import * as mapApi from './api/mapApi';
import { ApiError } from './api/ApiError';
import { renderWithProviders } from './test/renderWithProviders';
import type { MapDto, PolygonDto } from './types';

vi.mock('./api/mapApi');

const savedPolygon: PolygonDto = {
  id: '675800aa11bb22cc33dd44ee',
  name: null,
  vertices: [
    [32.08, 34.78],
    [32.09, 34.8],
    [32.07, 34.81],
  ],
  centroid: [32.08, 34.7967],
  bbox: [
    [32.07, 34.78],
    [32.09, 34.81],
  ],
  altitude: null,
  createdAt: '2026-12-10T09:30:00Z',
  updatedAt: '2026-12-10T09:30:00Z',
};

function mapWith(polygons: PolygonDto[]): MapDto {
  return { version: 'v1', polygons, objects: [] };
}

function mapSurface(): HTMLElement {
  const surface = document.querySelector<HTMLElement>('.leaflet-container');
  if (!surface) {
    throw new Error('Leaflet container not found');
  }
  return surface;
}

function clickMap(x: number, y: number) {
  fireEvent.click(mapSurface(), { clientX: x, clientY: y });
}

async function startDrawing() {
  await userEvent.click(
    within(screen.getByRole('region', { name: 'Polygon' })).getByRole('button', { name: 'Add' }),
  );
}

beforeEach(() => {
  vi.mocked(mapApi.getMap).mockResolvedValue(mapWith([]));
});

describe('App shell', () => {
  it('renders the four regions and the Map Data headers', async () => {
    renderWithProviders(<App />);

    expect(screen.getByRole('region', { name: 'Map' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Polygon' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Objects' })).toBeInTheDocument();
    const mapData = within(screen.getByRole('region', { name: 'Map Data' }));
    expect(mapData.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Object',
      'Lat',
      'Lon',
    ]);
    await waitFor(() => { expect(mapApi.getMap).toHaveBeenCalled(); });
  });

  it('keeps the Objects controls disabled in this slice', () => {
    renderWithProviders(<App />);
    const panel = within(screen.getByRole('region', { name: 'Objects' }));

    expect(panel.getByRole('combobox', { name: 'Symbol' })).toBeDisabled();
    panel.getAllByRole('button').forEach((button) => { expect(button).toBeDisabled(); });
  });

  it('starts the cursor readout at --', () => {
    renderWithProviders(<App />);

    expect(screen.getByRole('status', { name: 'Cursor position' })).toHaveTextContent('--');
  });
});

describe('Polygon flow', () => {
  it('shows a retry banner when the map fails to load', async () => {
    vi.mocked(mapApi.getMap).mockRejectedValue(new ApiError(0, { title: 'Network error', detail: 'Cannot reach the server.' }));
    renderWithProviders(<App />);

    const banner = await screen.findByRole('alert', {}, { timeout: 4000 });
    expect(banner).toHaveTextContent('Cannot reach the server.');

    vi.mocked(mapApi.getMap).mockResolvedValue(mapWith([savedPolygon]));
    await userEvent.click(within(banner).getByRole('button', { name: 'Retry' }));
    await waitFor(() => { expect(screen.queryByRole('alert')).not.toBeInTheDocument(); });
  });

  it('enables Delete All only with saved polygons and deletes only after confirmation', async () => {
    vi.mocked(mapApi.getMap).mockResolvedValue(mapWith([savedPolygon]));
    vi.mocked(mapApi.deleteAllPolygons).mockResolvedValue(undefined);
    renderWithProviders(<App />);
    const deleteAll = within(screen.getByRole('region', { name: 'Polygon' })).getByRole('button', { name: 'Delete All' });
    await waitFor(() => { expect(deleteAll).toBeEnabled(); });

    await userEvent.click(deleteAll);
    const dialog = screen.getByRole('dialog', { name: 'Delete all polygons?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(mapApi.deleteAllPolygons).not.toHaveBeenCalled();

    vi.mocked(mapApi.getMap).mockResolvedValue(mapWith([]));
    await userEvent.click(deleteAll);
    await userEvent.click(screen.getByRole('button', { name: 'Delete all' }));

    await waitFor(() => { expect(mapApi.deleteAllPolygons).toHaveBeenCalledOnce(); });
    expect(await screen.findByText('All polygons deleted.')).toBeInTheDocument();
    expect(deleteAll).toBeDisabled();
  });

  it('draws, closes and saves a polygon with one POST, then clears the draft', async () => {
    vi.mocked(mapApi.createPolygons).mockResolvedValue({ version: 'v2', items: [savedPolygon] });
    renderWithProviders(<App />);
    const panel = within(screen.getByRole('region', { name: 'Polygon' }));
    const save = panel.getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();

    await startDrawing();
    clickMap(100, 100);
    clickMap(200, 100);
    clickMap(200, 200);
    expect(save).toBeDisabled();
    clickMap(100, 100);
    await waitFor(() => { expect(save).toBeEnabled(); });
    expect(panel.getByRole('button', { name: 'Add' })).toBeDisabled();

    await userEvent.type(panel.getByLabelText('Name (optional)'), ' Zone A ');
    await userEvent.dblClick(save);

    await waitFor(() => { expect(mapApi.createPolygons).toHaveBeenCalledOnce(); });
    const [payload] = vi.mocked(mapApi.createPolygons).mock.calls[0] ?? [];
    expect(payload).toHaveLength(1);
    expect(payload?.[0]?.name).toBe('Zone A');
    expect(payload?.[0]?.vertices).toHaveLength(3);
    expect(await screen.findByText('Polygon saved.')).toBeInTheDocument();
    expect(panel.getByRole('button', { name: 'Add' })).toBeEnabled();
    expect(panel.getByLabelText('Name (optional)')).toHaveValue('');
  });

  it('sends a single POST when Save is clicked twice in the same tick', async () => {
    vi.mocked(mapApi.createPolygons).mockResolvedValue({ version: 'v2', items: [savedPolygon] });
    renderWithProviders(<App />);
    const panel = within(screen.getByRole('region', { name: 'Polygon' }));

    await startDrawing();
    clickMap(100, 100);
    clickMap(200, 100);
    clickMap(200, 200);
    clickMap(100, 100);
    const save = panel.getByRole('button', { name: 'Save' });
    await waitFor(() => { expect(save).toBeEnabled(); });

    fireEvent.click(save);
    fireEvent.click(save);

    await screen.findByText('Polygon saved.');
    expect(mapApi.createPolygons).toHaveBeenCalledOnce();
  });

  it('refuses to save a name longer than 100 characters', async () => {
    renderWithProviders(<App />);
    const panel = within(screen.getByRole('region', { name: 'Polygon' }));

    await startDrawing();
    clickMap(100, 100);
    clickMap(200, 100);
    clickMap(200, 200);
    clickMap(100, 100);
    fireEvent.change(panel.getByLabelText('Name (optional)'), { target: { value: 'x'.repeat(101) } });
    await userEvent.click(panel.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('at most 100 characters');
    expect(mapApi.createPolygons).not.toHaveBeenCalled();
  });

  it('disables Delete All while drawing so Esc cannot hit both the dialog and the drawing', async () => {
    vi.mocked(mapApi.getMap).mockResolvedValue(mapWith([savedPolygon]));
    renderWithProviders(<App />);
    const panel = within(screen.getByRole('region', { name: 'Polygon' }));
    await waitFor(() => { expect(panel.getByRole('button', { name: 'Delete All' })).toBeEnabled(); });

    await startDrawing();

    expect(panel.getByRole('button', { name: 'Delete All' })).toBeDisabled();
  });

  it('keeps the draft and shows an error toast when saving fails', async () => {
    vi.mocked(mapApi.createPolygons).mockRejectedValue(
      new ApiError(400, { title: 'Bad', errors: { '[0].vertices': ['Polygon edges must not cross.'] } }),
    );
    renderWithProviders(<App />);
    const panel = within(screen.getByRole('region', { name: 'Polygon' }));

    await startDrawing();
    clickMap(100, 100);
    clickMap(200, 100);
    clickMap(200, 200);
    clickMap(100, 100);
    await userEvent.click(panel.getByRole('button', { name: 'Save' }));

    const toast = await screen.findByRole('alert');
    expect(toast).toHaveTextContent('Polygon edges must not cross.');
    expect(panel.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('cancels drawing with Escape', async () => {
    renderWithProviders(<App />);
    const panel = within(screen.getByRole('region', { name: 'Polygon' }));

    await userEvent.click(panel.getByRole('button', { name: 'Add' }));
    expect(panel.getByRole('button', { name: 'Cancel' })).toBeEnabled();
    await userEvent.keyboard('{Escape}');

    expect(panel.getByRole('button', { name: 'Add' })).toBeEnabled();
    expect(panel.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });
});
