import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import * as mapApi from './api/mapApi';
import { ApiError } from './api/ApiError';
import { renderWithProviders } from './test/renderWithProviders';
import type { MapDto, ObjectDto, PolygonDto } from './types';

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

const savedObject: ObjectDto = {
  id: '675800aa11bb22cc33dd44ef',
  name: null,
  symbolType: 'jeep',
  position: [31.77, 35.21],
  altitude: null,
  createdAt: '2026-12-10T09:31:00Z',
  updatedAt: '2026-12-10T09:31:00Z',
};

function mapWith(polygons: PolygonDto[], objects: ObjectDto[] = []): MapDto {
  return { version: 'v1', polygons, objects };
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

describe('Objects flow', () => {
  function objectsPanel() {
    return within(screen.getByRole('region', { name: 'Objects' }));
  }

  async function startPlacing() {
    await userEvent.click(objectsPanel().getByRole('button', { name: 'Add' }));
  }

  it('places drafts of the selected symbol and saves them in one ordered POST', async () => {
    vi.mocked(mapApi.createObjects).mockResolvedValue({ version: 'v2', items: [savedObject] });
    renderWithProviders(<App />);
    const panel = objectsPanel();
    const save = panel.getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();

    await userEvent.selectOptions(panel.getByRole('combobox', { name: 'Symbol' }), 'jeep');
    await startPlacing();
    expect(panel.getByRole('button', { name: 'Add' })).toHaveAttribute('aria-pressed', 'true');
    clickMap(100, 100);
    clickMap(150, 100);
    clickMap(200, 100);
    await userEvent.selectOptions(panel.getByRole('combobox', { name: 'Symbol' }), 'marker');
    clickMap(250, 100);
    clickMap(300, 100);
    expect(document.querySelectorAll('.object-icon--jeep.object-icon--draft')).toHaveLength(3);
    expect(document.querySelectorAll('.object-icon--marker.object-icon--draft')).toHaveLength(2);

    fireEvent.click(save);
    fireEvent.click(save);

    expect(await screen.findByText('Object saved.')).toBeInTheDocument();
    expect(mapApi.createObjects).toHaveBeenCalledOnce();
    const [payload] = vi.mocked(mapApi.createObjects).mock.calls[0] ?? [];
    expect(payload?.map((item) => item.symbolType)).toEqual(['jeep', 'jeep', 'jeep', 'marker', 'marker']);
    expect(payload?.every((item) => item.name === null)).toBe(true);
    expect(payload?.[0]?.position.every(Number.isFinite)).toBe(true);
    expect(document.querySelectorAll('.object-icon--draft')).toHaveLength(0);
    expect(save).toBeDisabled();
  });

  it('keeps all drafts and shows the message when saving fails', async () => {
    vi.mocked(mapApi.createObjects).mockRejectedValue(new ApiError(0, { title: 'Network error', detail: 'Cannot reach the server.' }));
    renderWithProviders(<App />);

    await startPlacing();
    clickMap(100, 100);
    clickMap(200, 100);
    await userEvent.click(objectsPanel().getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server.');
    expect(document.querySelectorAll('.object-icon--draft')).toHaveLength(2);
    expect(objectsPanel().getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('removes the last draft on right click and leaves placing mode with Escape, keeping drafts', async () => {
    renderWithProviders(<App />);

    await startPlacing();
    clickMap(100, 100);
    clickMap(200, 100);
    fireEvent.contextMenu(mapSurface(), { clientX: 200, clientY: 100 });
    expect(document.querySelectorAll('.object-icon--draft')).toHaveLength(1);

    await userEvent.keyboard('{Escape}');

    expect(objectsPanel().getByRole('button', { name: 'Add' })).toHaveAttribute('aria-pressed', 'false');
    expect(document.querySelectorAll('.object-icon--draft')).toHaveLength(1);
    clickMap(300, 100);
    expect(document.querySelectorAll('.object-icon--draft')).toHaveLength(1);
  });

  it('keeps modes exclusive: polygon Add exits placing, object Add is disabled while drawing', async () => {
    renderWithProviders(<App />);
    const polygon = within(screen.getByRole('region', { name: 'Polygon' }));

    await startPlacing();
    await userEvent.click(polygon.getByRole('button', { name: 'Add' }));
    expect(objectsPanel().getByRole('button', { name: 'Add' })).toHaveAttribute('aria-pressed', 'false');
    expect(polygon.getByRole('button', { name: 'Cancel' })).toBeEnabled();
    expect(objectsPanel().getByRole('button', { name: 'Add' })).toBeDisabled();

    await userEvent.click(polygon.getByRole('button', { name: 'Cancel' }));
    expect(objectsPanel().getByRole('button', { name: 'Add' })).toBeEnabled();
  });

  it('exits placing mode on right click when there are no drafts left', async () => {
    renderWithProviders(<App />);

    await startPlacing();
    fireEvent.contextMenu(mapSurface(), { clientX: 100, clientY: 100 });

    expect(objectsPanel().getByRole('button', { name: 'Add' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('renders a saved object with an unknown symbol type as the fallback marker without crashing', async () => {
    vi.mocked(mapApi.getMap).mockResolvedValue(
      mapWith([], [{ ...savedObject, symbolType: 'tank' as ObjectDto['symbolType'] }]),
    );
    renderWithProviders(<App />);

    await waitFor(() => { expect(document.querySelector('.object-icon--marker.object-icon--saved')).not.toBeNull(); });
  });

  it('warns before unload only while unsaved drafts exist', async () => {
    renderWithProviders(<App />);
    const unload = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(unload()).toBe(false);

    await startPlacing();
    clickMap(100, 100);
    expect(unload()).toBe(true);

    fireEvent.contextMenu(mapSurface(), { clientX: 100, clientY: 100 });
    expect(unload()).toBe(false);
  });

  it('keeps the cache and shows an error when the create response is malformed', async () => {
    vi.mocked(mapApi.createObjects).mockRejectedValue(
      new ApiError(502, { title: 'Unexpected server response', detail: 'The server returned data in an unexpected format.' }),
    );
    renderWithProviders(<App />);

    await startPlacing();
    clickMap(100, 100);
    await userEvent.click(objectsPanel().getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('unexpected format');
    expect(document.querySelectorAll('.object-icon--draft')).toHaveLength(1);
  });

  it('disables Delete All polygons while placing objects', async () => {
    vi.mocked(mapApi.getMap).mockResolvedValue(mapWith([savedPolygon]));
    renderWithProviders(<App />);
    const polygon = within(screen.getByRole('region', { name: 'Polygon' }));
    await waitFor(() => { expect(polygon.getByRole('button', { name: 'Delete All' })).toBeEnabled(); });

    await startPlacing();

    expect(polygon.getByRole('button', { name: 'Delete All' })).toBeDisabled();
  });

  it('enables Delete only for a selected saved object and deletes it by id', async () => {
    vi.mocked(mapApi.getMap).mockResolvedValue(mapWith([], [savedObject]));
    vi.mocked(mapApi.deleteObject).mockResolvedValue(undefined);
    renderWithProviders(<App />);
    const panel = objectsPanel();
    expect(panel.getByRole('button', { name: 'Delete' })).toBeDisabled();
    await waitFor(() => { expect(document.querySelector('.object-icon--saved')).not.toBeNull(); });

    vi.mocked(mapApi.getMap).mockResolvedValue(mapWith([]));
    fireEvent.click(document.querySelector('.object-icon--saved') as Element);
    await waitFor(() => { expect(panel.getByRole('button', { name: 'Delete' })).toBeEnabled(); });
    expect(within(screen.getByRole('region', { name: 'Polygon' })).getByRole('button', { name: 'Delete' })).toBeDisabled();

    await userEvent.click(panel.getByRole('button', { name: 'Delete' }));

    await waitFor(() => { expect(mapApi.deleteObject).toHaveBeenCalledOnce(); });
    expect(vi.mocked(mapApi.deleteObject).mock.calls[0]?.[0]).toBe(savedObject.id);
    expect(await screen.findByText('Object deleted.')).toBeInTheDocument();
  });
});

describe('Map Data table and sync', () => {
  function tableRows() {
    const panel = within(screen.getByRole('region', { name: 'Map Data' }));
    return panel.getAllByRole('row').slice(1);
  }

  it('lists saved polygons and objects with centroid and position coordinates', async () => {
    vi.mocked(mapApi.getMap).mockResolvedValue(mapWith([{ ...savedPolygon, name: 'Zone A' }], [savedObject]));
    renderWithProviders(<App />);

    await waitFor(() => { expect(tableRows()).toHaveLength(2); });
    expect(tableRows()[0]).toHaveTextContent('Zone A');
    expect(tableRows()[0]).toHaveTextContent('32.080000');
    expect(tableRows()[0]).toHaveTextContent('34.796700');
    expect(tableRows()[1]).toHaveTextContent('Jeep');
    expect(tableRows()[1]).toHaveTextContent('31.770000');
    expect(tableRows()[1]).toHaveTextContent('35.210000');
  });

  it('shows draft rows, discards one without any network call and removes its marker', async () => {
    renderWithProviders(<App />);
    await userEvent.click(within(screen.getByRole('region', { name: 'Objects' })).getByRole('button', { name: 'Add' }));
    clickMap(100, 100);
    clickMap(200, 100);

    expect(tableRows()).toHaveLength(2);
    tableRows().forEach((row) => { expect(row).toHaveTextContent('Draft (Unsaved)'); });
    expect(document.querySelectorAll('.object-icon--draft')).toHaveLength(2);

    const discard = within(tableRows()[0] as HTMLElement).getByRole('button', { name: 'Discard draft' });
    await userEvent.click(discard);

    expect(tableRows()).toHaveLength(1);
    expect(document.querySelectorAll('.object-icon--draft')).toHaveLength(1);
    expect(mapApi.createObjects).not.toHaveBeenCalled();
    expect(mapApi.deleteObject).not.toHaveBeenCalled();
  });

  it('selects a saved row, enabling only the matching Delete, and a draft row enables none', async () => {
    vi.mocked(mapApi.getMap).mockResolvedValue(mapWith([savedPolygon], [savedObject]));
    renderWithProviders(<App />);
    await waitFor(() => { expect(tableRows()).toHaveLength(2); });
    const polygonDelete = within(screen.getByRole('region', { name: 'Polygon' })).getByRole('button', { name: 'Delete' });
    const objectDelete = within(screen.getByRole('region', { name: 'Objects' })).getByRole('button', { name: 'Delete' });

    await userEvent.click(tableRows()[0] as HTMLElement);
    expect(tableRows()[0]).toHaveAttribute('aria-current', 'true');
    expect(polygonDelete).toBeEnabled();
    expect(objectDelete).toBeDisabled();

    await userEvent.click(tableRows()[1] as HTMLElement);
    expect(polygonDelete).toBeDisabled();
    expect(objectDelete).toBeEnabled();

    await userEvent.click(within(screen.getByRole('region', { name: 'Objects' })).getByRole('button', { name: 'Add' }));
    clickMap(100, 100);
    await userEvent.click(within(screen.getByRole('region', { name: 'Objects' })).getByRole('button', { name: 'Add' }));
    await userEvent.click(tableRows()[2] as HTMLElement);
    expect(tableRows()[2]).toHaveAttribute('aria-current', 'true');
    expect(polygonDelete).toBeDisabled();
    expect(objectDelete).toBeDisabled();
  });

  describe('polling', () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('refetches every 10 seconds', async () => {
      renderWithProviders(<App />);
      await waitFor(() => { expect(mapApi.getMap).toHaveBeenCalledTimes(1); });

      await act(async () => { await vi.advanceTimersByTimeAsync(10_100); });
      expect(mapApi.getMap).toHaveBeenCalledTimes(2);
      await act(async () => { await vi.advanceTimersByTimeAsync(10_100); });
      expect(mapApi.getMap).toHaveBeenCalledTimes(3);
    });

    it('keeps a just-saved polygon visible when a poll that started before the save answers late (invalidate cancels it)', async () => {
      renderWithProviders(<App />);
      await waitFor(() => { expect(mapApi.getMap).toHaveBeenCalledTimes(1); });

      let answerStalePoll: (map: MapDto) => void = () => undefined;
      vi.mocked(mapApi.getMap).mockImplementationOnce(
        () => new Promise<MapDto>((resolve) => { answerStalePoll = resolve; }),
      );
      await act(async () => { await vi.advanceTimersByTimeAsync(10_100); });
      expect(mapApi.getMap).toHaveBeenCalledTimes(2);

      vi.mocked(mapApi.createPolygons).mockResolvedValue({ version: 'v2', items: [savedPolygon] });
      vi.mocked(mapApi.getMap).mockResolvedValue({ version: 'v2', polygons: [savedPolygon], objects: [] });
      await startDrawing();
      clickMap(100, 100);
      clickMap(200, 100);
      clickMap(200, 200);
      clickMap(100, 100);
      const save = within(screen.getByRole('region', { name: 'Polygon' })).getByRole('button', { name: 'Save' });
      await waitFor(() => { expect(save).toBeEnabled(); });
      await userEvent.click(save);
      expect(await screen.findByText('Polygon saved.')).toBeInTheDocument();

      act(() => { answerStalePoll(mapWith([])); });

      expect(tableRows()).toHaveLength(1);
    });

    it('adds objects saved elsewhere without touching the local drafts or drawing mode', async () => {
      renderWithProviders(<App />);
      const polygon = within(screen.getByRole('region', { name: 'Polygon' }));
      await userEvent.click(polygon.getByRole('button', { name: 'Add' }));
      clickMap(100, 100);
      clickMap(200, 100);

      vi.mocked(mapApi.getMap).mockResolvedValue(mapWith([], [savedObject]));
      await act(async () => { await vi.advanceTimersByTimeAsync(10_100); });

      expect(tableRows()).toHaveLength(1);
      expect(tableRows()[0]).toHaveTextContent('Jeep');
      expect(document.querySelectorAll('.object-icon--saved')).toHaveLength(1);
      expect(document.querySelectorAll('.leaflet-pane path')).not.toHaveLength(0);
      expect(polygon.getByRole('button', { name: 'Cancel' })).toBeEnabled();
    });

    it('clears the selection when the selected item is deleted elsewhere, without an error', async () => {
      vi.mocked(mapApi.getMap).mockResolvedValue(mapWith([], [savedObject]));
      renderWithProviders(<App />);
      await waitFor(() => { expect(tableRows()).toHaveLength(1); });
      const objectDelete = within(screen.getByRole('region', { name: 'Objects' })).getByRole('button', { name: 'Delete' });
      await userEvent.click(tableRows()[0] as HTMLElement);
      expect(objectDelete).toBeEnabled();

      vi.mocked(mapApi.getMap).mockResolvedValue(mapWith([]));
      await act(async () => { await vi.advanceTimersByTimeAsync(10_100); });

      expect(tableRows()).toHaveLength(0);
      expect(objectDelete).toBeDisabled();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('shows a Sync problem indicator on a failed poll, keeps the data and clears it on success', async () => {
      vi.mocked(mapApi.getMap).mockResolvedValue(mapWith([], [savedObject]));
      renderWithProviders(<App />);
      await waitFor(() => { expect(tableRows()).toHaveLength(1); });

      vi.mocked(mapApi.getMap).mockRejectedValue(new ApiError(0, { title: 'Network error', detail: 'Cannot reach the server.' }));
      await act(async () => { await vi.advanceTimersByTimeAsync(10_100); });
      await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });

      expect(screen.getByText('Sync problem')).toBeInTheDocument();
      expect(tableRows()).toHaveLength(1);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      vi.mocked(mapApi.getMap).mockResolvedValue(mapWith([], [savedObject]));
      await act(async () => { await vi.advanceTimersByTimeAsync(10_100); });

      expect(screen.queryByText('Sync problem')).not.toBeInTheDocument();
    });
  });

  it('highlights a selected draft object on the map while keeping the draft ring', async () => {
    renderWithProviders(<App />);
    const objects = within(screen.getByRole('region', { name: 'Objects' }));
    await userEvent.click(objects.getByRole('button', { name: 'Add' }));
    clickMap(100, 100);
    await userEvent.click(objects.getByRole('button', { name: 'Add' }));
    const row = within(screen.getByRole('region', { name: 'Map Data' })).getAllByRole('row')[1] as HTMLElement;

    expect(document.querySelector('.object-icon--selected')).toBeNull();
    await userEvent.click(row);

    const icon = document.querySelector('.object-icon--draft.object-icon--selected');
    expect(icon).not.toBeNull();
    expect(icon?.querySelector('.object-icon__ring')).not.toBeNull();
    expect(icon?.querySelector('.object-icon__halo')).not.toBeNull();
  });

  it('adds a selection ring to a selected closed draft polygon', async () => {
    renderWithProviders(<App />);
    const polygon = within(screen.getByRole('region', { name: 'Polygon' }));
    await userEvent.click(polygon.getByRole('button', { name: 'Add' }));
    clickMap(100, 100);
    clickMap(200, 100);
    clickMap(200, 200);
    clickMap(100, 100);
    const paths = () => document.querySelectorAll('.leaflet-pane path').length;
    const before = paths();

    await userEvent.click(within(screen.getByRole('region', { name: 'Map Data' })).getAllByRole('row')[1] as HTMLElement);

    expect(paths()).toBe(before + 1);
  });
});

describe('Clicks on another copy of the world', () => {
  const FAR_EAST_X = 28_300;

  it('stores an object placed at longitude about 190 as a longitude inside -180..180', async () => {
    vi.mocked(mapApi.createObjects).mockResolvedValue({ version: 'v2', items: [savedObject] });
    renderWithProviders(<App />);
    const objects = within(screen.getByRole('region', { name: 'Objects' }));

    await userEvent.click(objects.getByRole('button', { name: 'Add' }));
    clickMap(FAR_EAST_X, 100);
    await userEvent.click(objects.getByRole('button', { name: 'Save' }));

    await waitFor(() => { expect(mapApi.createObjects).toHaveBeenCalledOnce(); });
    const lon = vi.mocked(mapApi.createObjects).mock.calls[0]?.[0][0]?.position[1] ?? Number.NaN;
    expect(lon).toBeGreaterThanOrEqual(-180);
    expect(lon).toBeLessThanOrEqual(180);
    expect(lon).toBeCloseTo(190.3 - 360, 0);
  });

  it('closes a polygon drawn on another world copy and saves wrapped vertices', async () => {
    vi.mocked(mapApi.createPolygons).mockResolvedValue({ version: 'v2', items: [savedPolygon] });
    renderWithProviders(<App />);
    const polygon = within(screen.getByRole('region', { name: 'Polygon' }));

    await userEvent.click(polygon.getByRole('button', { name: 'Add' }));
    clickMap(FAR_EAST_X, 100);
    clickMap(FAR_EAST_X + 200, 100);
    clickMap(FAR_EAST_X + 200, 200);
    clickMap(FAR_EAST_X, 100);
    const save = polygon.getByRole('button', { name: 'Save' });
    await waitFor(() => { expect(save).toBeEnabled(); });
    await userEvent.click(save);

    await waitFor(() => { expect(mapApi.createPolygons).toHaveBeenCalledOnce(); });
    const vertices = vi.mocked(mapApi.createPolygons).mock.calls[0]?.[0][0]?.vertices ?? [];
    expect(vertices).toHaveLength(3);
    vertices.forEach(([, lon]) => {
      expect(lon).toBeGreaterThanOrEqual(-180);
      expect(lon).toBeLessThanOrEqual(180);
    });
  });
});
