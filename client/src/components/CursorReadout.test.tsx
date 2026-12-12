import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CursorReadout } from './CursorReadout';

describe('CursorReadout', () => {
  it('shows -- when the cursor is outside the map', () => {
    render(<CursorReadout position={null} />);

    expect(screen.getByRole('status', { name: 'Cursor position' })).toHaveTextContent('--');
  });

  it('shows lat and lon with 5 decimals', () => {
    render(<CursorReadout position={[31.5, 34.812345678]} />);

    expect(screen.getByRole('status', { name: 'Cursor position' })).toHaveTextContent(
      'Lat 31.50000 Lon 34.81235',
    );
  });
});
