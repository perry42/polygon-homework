import type { SymbolType } from '../types';

export interface Glyph {
  size: [number, number];
  anchor: [number, number];
  ringCenter: [number, number];
  shapes: string;
}

const MARKER_SHAPES = `
  <path class="object-icon__body" d="M18 37 C18 37 8 26 8 19 a10 10 0 1 1 20 0 C28 26 18 37 18 37 Z" />
  <circle class="object-icon__hole" cx="18" cy="19" r="3.6" />`;

const JEEP_SHAPES = `
  <path class="object-icon__body" d="M5 23 V17.5 H9 L11.5 12 H23 L25.5 17.5 H31 V23 Z" />
  <path class="object-icon__hole" d="M13 14.2 H17.4 V17.2 H11.7 Z M19.4 14.2 H22 L23.4 17.2 H19.4 Z" />
  <circle class="object-icon__wheel" cx="11" cy="24" r="3.2" />
  <circle class="object-icon__wheel" cx="25" cy="24" r="3.2" />`;

export const GLYPHS: Record<SymbolType, Glyph> = {
  marker: { size: [36, 40], anchor: [18, 37], ringCenter: [18, 19], shapes: MARKER_SHAPES },
  jeep: { size: [36, 36], anchor: [18, 18], ringCenter: [18, 18], shapes: JEEP_SHAPES },
};
