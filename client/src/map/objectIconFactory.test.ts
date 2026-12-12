import { describe, expect, it } from 'vitest';
import { createObjectVisual, OBJECT_Z_INDEX_OFFSET, type ObjectVisual } from './objectIconFactory';

function htmlOf(visual: ObjectVisual): string {
  const { html } = visual.icon.options;
  if (typeof html !== 'string') {
    throw new Error('Expected string icon html');
  }
  return html;
}

describe('createObjectVisual', () => {
  it('returns distinct icons for marker and jeep', () => {
    const marker = createObjectVisual('marker');
    const jeep = createObjectVisual('jeep');

    expect(marker.icon).not.toBe(jeep.icon);
    expect(htmlOf(marker)).not.toEqual(htmlOf(jeep));
    expect(marker.icon.options.className).toContain('object-icon--marker');
    expect(jeep.icon.options.className).toContain('object-icon--jeep');
  });

  it('lifts objects above polygons', () => {
    expect(createObjectVisual('marker').zIndexOffset).toBe(OBJECT_Z_INDEX_OFFSET);
    expect(createObjectVisual('jeep').zIndexOffset).toBeGreaterThan(0);
  });

  it('marks drafts with a dashed ring and a draft class, saved icons without', () => {
    const saved = createObjectVisual('jeep', 'saved');
    const draft = createObjectVisual('jeep', 'draft');

    expect(saved.icon.options.className).toContain('object-icon--saved');
    expect(htmlOf(saved)).not.toContain('object-icon__ring');
    expect(draft.icon.options.className).toContain('object-icon--draft');
    expect(htmlOf(draft)).toContain('object-icon__ring');
  });

  it('draws a halo for the selected state and reuses icons per type and state', () => {
    const selected = createObjectVisual('marker', 'selected');

    expect(htmlOf(selected)).toContain('object-icon__halo');
    expect(createObjectVisual('marker', 'selected')).toBe(selected);
    expect(createObjectVisual('marker', 'saved')).not.toBe(selected);
  });

  it('falls back to the marker icon for an unknown symbol type instead of throwing', () => {
    const unknown = createObjectVisual('tank', 'saved');

    expect(unknown).toBe(createObjectVisual('marker', 'saved'));
  });

  it('keeps the dashed draft ring and adds a halo for a selected draft', () => {
    const visual = createObjectVisual('jeep', 'draftSelected');
    const html = htmlOf(visual);

    expect(visual.icon.options.className).toContain('object-icon--draft');
    expect(visual.icon.options.className).toContain('object-icon--selected');
    expect(html).toContain('object-icon__ring');
    expect(html).toContain('object-icon__halo');
    expect(createObjectVisual('jeep', 'draft')).not.toBe(visual);
  });
});
