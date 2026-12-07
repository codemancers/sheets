'use client';

import type { CellContext, Row, RowData } from '@tanstack/react-table';
import type { SheetFeatures } from '../hooks/use-sheet.js';
import { cx } from './cx.js';
import { useContext, useEffect, useRef } from 'react';
import { SheetCell } from './sheet-cell.js';
import { SheetWindowContext } from './sheet-window.js';
import { SheetTextCell } from './cells/text-cell.js';
import { SheetRowNumber } from './sheet-row-number.js';
import { SheetSpacerColumn } from './sheet-spacer-column.js';
import { pinnedCell, sheetGrid } from './grid.js';
import {
  cellStatusKey,
  type CellStatusState,
} from '../hooks/use-cell-status.js';
import type { RowChangesState } from '../hooks/use-row-changes.js';

export type SheetRowProps<TData extends RowData> = {
  row: Row<SheetFeatures, TData>;
  rowIndex: number;
  rowHeight: number;
  highlight?: boolean;
  /** The row is open in a drawer or panel (see `useRowDrawer`). */
  open?: boolean;
  cellStatus?: CellStatusState;
  rowChanges?: RowChangesState;
};

/**
 * Calls the column's cell renderer inside a component whose type never
 * changes. TanStack's flexRender uses the renderer itself as the component
 * type, so columns rebuilt on a render (an inline array, or a memo whose deps
 * changed) remounted every cell and closed any open editor.
 */
function SheetCellContent<TData extends RowData>({
  context,
}: {
  context: CellContext<SheetFeatures, TData, unknown>;
}) {
  const render = context.column.columnDef.cell;
  const content = typeof render === 'function' ? render(context) : render;
  // A bare value (a column with no cell renderer gets TanStack's, which
  // returns the value as a string) needs the text cell's padding.
  return typeof content === 'string' || typeof content === 'number' ? (
    <SheetTextCell>{content}</SheetTextCell>
  ) : (
    content
  );
}

export function SheetRow<TData extends RowData>({
  row,
  rowIndex,
  rowHeight,
  highlight = false,
  open = false,
  cellStatus,
  rowChanges,
}: SheetRowProps<TData>) {
  const cells = row.getVisibleCells();
  const ref = useRef<HTMLDivElement | null>(null);
  const windowing = useContext(SheetWindowContext);
  const scrollsItself = windowing === null;

  // Scroll the highlighted row into view on the frame it becomes highlighted.
  // jsdom (vitest) doesn't implement scrollIntoView; guard so tests don't crash.
  useEffect(() => {
    if (
      highlight &&
      scrollsItself &&
      ref.current &&
      typeof ref.current.scrollIntoView === 'function'
    ) {
      ref.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlight, scrollsItself]);

  return (
    <div
      ref={ref}
      role="row"
      aria-rowindex={
        windowing ? windowing.headerRows + rowIndex + 1 : undefined
      }
      aria-current={open || undefined}
      // For tests in apps, which can't see a highlight by its colour.
      data-highlighted={highlight || undefined}
      // The tint is a variable, so pinned cells can paint it over their own
      // background (see pinnedCell).
      className={cx(
        'grid scroll-mb-16 bg-(--sheet-row-tint) transition-[--sheet-row-tint] duration-1000',
        highlight
          ? '[--sheet-row-tint:var(--color-sheet-highlight)] dark:[--sheet-row-tint:var(--color-sheet-highlight-dark)]'
          : open
            ? '[--sheet-row-tint:color-mix(in_oklab,var(--color-sheet-fg)_5%,transparent)] dark:[--sheet-row-tint:color-mix(in_oklab,var(--color-sheet-fg-dark)_5%,transparent)]'
            : 'hover:[--sheet-row-tint:color-mix(in_oklab,var(--color-sheet-fg)_2.5%,transparent)] dark:hover:[--sheet-row-tint:color-mix(in_oklab,var(--color-sheet-fg-dark)_2.5%,transparent)]',
      )}
      style={{ ...sheetGrid, minHeight: `${rowHeight}px` }}
    >
      <SheetRowNumber
        label={rowIndex + 1}
        pinned={row.table.getIsSomeColumnsPinned('start')}
      />
      {cells.map((cell, idx) => (
        <SheetCell
          key={cell.id}
          {...pinnedCell(cell.column)}
          isFirstCol={idx === 0}
          rowId={row.id}
          columnId={cell.column.id}
          columnLabel={
            typeof cell.column.columnDef.header === 'string'
              ? cell.column.columnDef.header
              : cell.column.id
          }
          cellStatus={cellStatus}
          rowChanges={rowChanges}
          status={cellStatus?.statuses[cellStatusKey(row.id, cell.column.id)]}
        >
          <SheetCellContent context={cell.getContext()} />
        </SheetCell>
      ))}
      <SheetSpacerColumn />
    </div>
  );
}
