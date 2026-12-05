'use client';

import { createContext } from 'react';

/**
 * Set by the windowed sheet, which draws only the rows on screen. Each row
 * it draws takes its place in the whole table from this (`aria-rowindex`).
 * A highlighted row doesn't scroll itself into view under it: in a window a
 * row mounts again each time it scrolls back in, so the windowed sheet
 * scrolls to it instead. Internal.
 */
export const SheetWindowContext = createContext<{
  /** The header rows, above the first row. */
  headerRows: number;
  /** The rows loaded, drawn or not. */
  rowCount: number;
} | null>(null);
