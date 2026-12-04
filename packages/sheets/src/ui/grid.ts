import type { CSSProperties } from 'react';
import type { Column, RowData, Table } from '@tanstack/react-table';
import type { SheetFeatures } from '../hooks/use-sheet.js';

/**
 * Header, body and footer rows lay out on the column tracks the Sheet root
 * sets as --sheet-columns. Resizing a column then updates one variable on the
 * root instead of a prop on every row.
 */
export const sheetGrid: CSSProperties = {
  gridTemplateColumns: 'var(--sheet-columns)',
};

const ROW_NUMBER_WIDTH = 40;

/**
 * The visible leaf columns in the order they're shown: pinned to the start,
 * then the rest, then pinned to the end. Headers and a row's cells follow
 * pinning, but TanStack v9's `getVisibleLeafColumns` doesn't.
 */
export function shownLeafColumns<TData extends RowData>(
  table: Table<SheetFeatures, TData>,
) {
  return [
    ...table.getStartVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getEndVisibleLeafColumns(),
  ];
}

/**
 * The variables the Sheet root sets for its rows: the column tracks, each
 * start-pinned column's offset (--sheet-pin-<index>), and the pinned width,
 * which focus scrolls clear of. Written on every resize, so the offsets
 * follow a pinned column being resized without a render.
 */
export function sheetColumnVars<TData extends RowData>(
  table: Table<SheetFeatures, TData>,
) {
  const widths = shownLeafColumns(table)
    .map((column) => `${column.getSize()}px`)
    .join(' ');
  // The row-number column, each visible leaf column's width, then a spacer
  // that fills the rest. Leaf columns, so grouped headers span their columns
  // rather than add tracks.
  const vars: Record<string, string> = {
    '--sheet-columns': `${ROW_NUMBER_WIDTH}px ${widths} 1fr`,
  };
  const pinned = table.getStartVisibleLeafColumns();
  pinned.forEach((column, index) => {
    vars[`--sheet-pin-${index}`] =
      `${ROW_NUMBER_WIDTH + column.getStart('start')}px`;
  });
  vars['--sheet-pinned-width'] = pinned.length
    ? `${ROW_NUMBER_WIDTH + table.getStartTotalSize()}px`
    : '0px';
  return vars;
}

/**
 * Opaque, so the columns scrolling under a pinned cell don't show through,
 * with the row's tint (--sheet-row-tint) painted on top.
 */
export const pinnedBackground =
  'bg-sheet-bg bg-[linear-gradient(var(--sheet-row-tint),var(--sheet-row-tint))] dark:bg-sheet-bg-dark';

/**
 * Keeps a start-pinned leaf column's header or cell in place while the sheet
 * scrolls sideways. Nothing for other columns, and for group headers, which
 * scroll: the sheet's own menu pins only columns outside a group.
 */
export function pinnedCell<TData extends RowData>(
  column: Column<SheetFeatures, TData, unknown>,
): { pinned?: boolean; style?: CSSProperties; className?: string } {
  if (column.columns.length > 0 || column.getIsPinned() !== 'start') return {};
  return {
    pinned: true,
    // Inline, with the offset each column needs. A cell showing a status sets
    // `relative`, which this overrides: either one anchors the status popover.
    style: {
      position: 'sticky',
      insetInlineStart: `var(--sheet-pin-${column.getIndex('start')})`,
      zIndex: 1,
    },
    // The last one's own border is darker, to mark where the pinned columns
    // end. Important, to win over the border colour every cell sets.
    className: column.getIsLastColumn('start')
      ? `${pinnedBackground} border-e-sheet-fg/20! dark:border-e-sheet-fg-dark/20!`
      : pinnedBackground,
  };
}
