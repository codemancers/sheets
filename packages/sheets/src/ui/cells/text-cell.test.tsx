import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SheetTextCell } from './text-cell.js';

describe('SheetTextCell', () => {
  it('shows its text', () => {
    render(<SheetTextCell>Alpha</SheetTextCell>);
    expect(screen.getByText('Alpha')).toBeTruthy();
  });

  it('uses the muted colour when muted', () => {
    render(<SheetTextCell muted>Archived</SheetTextCell>);
    expect(screen.getByText('Archived').className).toContain(
      'text-sheet-muted',
    );
  });
});
