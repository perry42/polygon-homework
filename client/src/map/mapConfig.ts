import type { LatLonTuple } from '../types';

export const INITIAL_CENTER: LatLonTuple = [31.5, 34.8];
export const INITIAL_ZOOM = 8;

export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const POLYGON_PANE = 'polygonPane';
export const OBJECT_PANE = 'objectPane';
