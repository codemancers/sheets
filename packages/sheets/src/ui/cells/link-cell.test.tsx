import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { SheetLinkCell } from './link-cell.js';

describe('SheetLinkCell', () => {
  it('links its text to href', () => {
    render(<SheetLinkCell href="/rows/7">Alpha</SheetLinkCell>);
    const link = screen.getByRole('link', { name: 'Alpha' });
    expect(link.getAttribute('href')).toBe('/rows/7');
  });

  it("renders through the app's own link component", () => {
    function RouterLink({
      children,
      ...props
    }: {
      href: string;
      className?: string;
      children?: ReactNode;
    }) {
      return (
        <a data-router="" {...props}>
          {children}
        </a>
      );
    }
    render(
      <SheetLinkCell href="/rows/7" LinkComponent={RouterLink}>
        Alpha
      </SheetLinkCell>,
    );

    const link = screen.getByRole('link', { name: 'Alpha' });
    expect(link.hasAttribute('data-router')).toBe(true);
    expect(link.getAttribute('href')).toBe('/rows/7');
    // The cell's styling still reaches the app's link.
    expect(link.className).toContain('text-sheet-link');
  });
});
