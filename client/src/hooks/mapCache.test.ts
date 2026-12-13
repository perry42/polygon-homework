import { describe, expect, it } from 'vitest';
import { appendById } from './mapCache';

describe('appendById', () => {
  it('appends new items after the existing ones', () => {
    expect(appendById([{ id: 'a' }], [{ id: 'b' }])).toEqual([{ id: 'a' }, { id: 'b' }]);
  });

  it('does not duplicate an item a poll already brought in', () => {
    expect(appendById([{ id: 'a' }, { id: 'b' }], [{ id: 'b' }])).toEqual([{ id: 'a' }, { id: 'b' }]);
  });
});
