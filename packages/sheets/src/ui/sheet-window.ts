'use client';

import { createContext } from 'react';

/**
 * Set by the windowed sheet: rows take their `aria-rowindex` from it, and a
 * highlighted row leaves scrolling to the sheet. Internal.
 */
export const SheetWindowContext = createContext<{
  headerRows: number;
  /** The rows loaded, drawn or not. */
  rowCount: number;
} | null>(null);
