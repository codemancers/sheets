'use client';

import type { ReactNode, Ref } from 'react';
import type { RowData } from '@tanstack/react-table';
import type { SheetInstance } from '../hooks/use-sheet.js';
import { SheetRow } from './sheet-row.js';
import { SheetShell, type SheetBodyProps } from './sheet-shell.js';
import type { SheetLabels } from './labels.js';

export type SheetProps<TData extends RowData> = {
  instance: SheetInstance<TData>;
  className?: string;
  /** Minimum row height, in pixels. */
  rowHeight?: number;
  isLoading?: boolean;
  loadingState?: ReactNode;
  emptyState?: ReactNode;
  /** Shows the add-row button, right below the rows, which calls this. */
  onAddRow?: () => void;
  addRowDisabled?: boolean;
  /**
   * The id of a row to highlight and scroll into view: TanStack's `row.id`,
   * which is the entity's own id when `getRowId` is set. Clear it after a
   * moment to fade the highlight.
   */
  highlightedRowId?: string;
  /**
   * The id of the row open in a drawer or panel, which is marked as current
   * (`useRowDrawer().openRowId`).
   */
  openRowId?: string | null;
  /** Replaces any of the text the sheet renders itself, e.g. to translate it. */
  labels?: Partial<SheetLabels>;
  /**
   * Lets people move columns: by dragging a header's handle onto another
   * header, or from the menu the handle opens. A column with
   * `meta: { enableColumnOrdering: false }` stays where it is, and a column
   * in a group stays in its group. The order is TanStack's `columnOrder`.
   */
  enableColumnOrdering?: boolean;
  /**
   * Adds "Pin column" and "Unpin column" to each header's menu. A pinned
   * column moves to the start and stays in view while the sheet scrolls
   * sideways. Columns in a group can't be pinned from the menu. The state is
   * TanStack's `columnPinning`.
   */
  enableColumnPinning?: boolean;
  /**
   * Adds "Hide column" to each header's menu. Show hidden columns again with
   * `SheetColumnsMenu`. The state is TanStack's `columnVisibility`.
   */
  enableColumnHiding?: boolean;
  /**
   * Called once when the sheet is scrolled within 500px of its end, such as
   * to load the next rows, and again after the row count changes or after
   * it's scrolled away from the end and back. Pass it only while there's
   * more to load and nothing loading: it's called as soon as it's passed if
   * the sheet is near its end. Not called while `isLoading` or
   * `isLoadingMore` is set.
   */
  onEndReached?: () => void;
  /** The next rows are on their way: shows placeholder rows after the rows. */
  isLoadingMore?: boolean;
  /**
   * The sheet's root element, which is what scrolls, e.g. to scroll back to
   * the top with `scrollTo({ top: 0 })`.
   */
  ref?: Ref<HTMLDivElement>;
};

/** Draws every row. */
function AllRows<TData extends RowData>({
  rows,
  rowHeight,
  highlightedRowId,
  openRowId,
  cellStatus,
  rowChanges,
}: SheetBodyProps<TData>) {
  return rows.map((row, idx) => (
    <SheetRow
      key={row.id}
      row={row}
      rowIndex={idx}
      rowHeight={rowHeight}
      highlight={highlightedRowId === row.id}
      open={openRowId === row.id}
      cellStatus={cellStatus}
      rowChanges={rowChanges}
    />
  ));
}

export function Sheet<TData extends RowData>(props: SheetProps<TData>) {
  return <SheetShell {...props} Body={AllRows} />;
}
