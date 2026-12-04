'use client';

import type { ReactNode } from 'react';
import { cx } from './cx.js';
import { pinnedBackground } from './grid.js';
import { useSheetLabels } from './labels.js';

export type SheetRowNumberProps = {
  label?: string | number;
  className?: string;
  /** The header row's corner cell, which heads the row-number column. */
  isHeader?: boolean;
  /**
   * Stays in place while the sheet scrolls sideways, ahead of the pinned
   * columns. The sheet sets it while any column is pinned.
   */
  pinned?: boolean;
  /** Shown in the header's corner cell instead of its hidden name. */
  children?: ReactNode;
};

export function SheetRowNumber({
  label,
  className,
  isHeader,
  pinned,
  children,
}: SheetRowNumberProps) {
  const labels = useSheetLabels();
  return (
    <div
      role={isHeader ? 'columnheader' : 'rowheader'}
      // Focus inside, such as on the columns button, doesn't scroll the
      // sheet: see the sheet's scroll padding.
      data-pinned={pinned || undefined}
      className={cx(
        // The grey is a layer over the cell, so a pinned cell's opaque
        // background goes under it.
        'flex items-center justify-center border-e border-b border-e-sheet-fg/5 border-b-sheet-fg/5 text-xs text-sheet-muted select-none before:pointer-events-none before:absolute before:inset-0 before:bg-sheet-fg/2.5 dark:border-e-sheet-fg-dark/5 dark:border-b-sheet-fg-dark/5 dark:text-sheet-muted-dark dark:before:bg-sheet-fg-dark/2.5',
        pinned ? cx('sticky start-0 z-[1]', pinnedBackground) : 'relative',
        className,
      )}
    >
      {isHeader ? (
        <>
          <span className="sr-only">{labels.rowNumber}</span>
          {children}
        </>
      ) : (
        (label ?? '')
      )}
    </div>
  );
}
