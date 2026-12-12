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
  <path class="object-icon__body" d="M8 24 V10 H21.6 L23.6 15.6 H29.6 L31.6 17.6 V24 Z" />
  <path class="object-icon__hole" d="M10.8 12.2 H14.8 V15.6 H10.8 Z M16.6 12.2 H20.4 L21.7 15.6 H16.6 Z" />
  <circle class="object-icon__wheel" cx="6.2" cy="15.8" r="3.6" />
  <circle class="object-icon__hub" cx="6.2" cy="15.8" r="1.1" />
  <circle class="object-icon__wheel" cx="13.2" cy="24.4" r="3.9" />
  <circle class="object-icon__hub" cx="13.2" cy="24.4" r="1.2" />
  <circle class="object-icon__wheel" cx="26.4" cy="24.4" r="3.9" />
  <circle class="object-icon__hub" cx="26.4" cy="24.4" r="1.2" />`;

export const GLYPHS: Record<SymbolType, Glyph> = {
  marker: { size: [36, 40], anchor: [18, 37], ringCenter: [18, 19], shapes: MARKER_SHAPES },
  jeep: { size: [36, 36], anchor: [18, 18], ringCenter: [18, 18], shapes: JEEP_SHAPES },
};
