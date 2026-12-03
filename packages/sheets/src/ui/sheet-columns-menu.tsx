'use client';

import { useId, useRef, useState } from 'react';
import type { RowData, Table } from '@tanstack/react-table';
import type { SheetFeatures, SheetInstance } from '../hooks/use-sheet.js';
import { columnLabel } from './column-order.js';
import { cx } from './cx.js';
import { Columns3 } from './icons.js';
import { useSheetLabels, type SheetLabels } from './labels.js';

export type SheetColumnsMenuProps<TData extends RowData> = {
  instance: SheetInstance<TData>;
  className?: string;
  /**
   * Replaces the menu's text. It sits outside `Sheet`, so `Sheet`'s `labels`
   * don't reach it.
   */
  labels?: Partial<Pick<SheetLabels, 'columns'>>;
};

/**
 * A "Columns" button with a checklist of the sheet's columns, to show or hide
 * each one: the way back for a column hidden from its header. Place it in
 * your own toolbar. A column with `enableHiding: false` stays checked.
 */
export function SheetColumnsMenu<TData extends RowData>({
  instance,
  ...props
}: SheetColumnsMenuProps<TData>) {
  return <ColumnsMenu table={instance.table} {...props} />;
}

/**
 * The columns menu behind `SheetColumnsMenu`, and the icon button `Sheet`
 * puts in its top-left corner when columns can be hidden.
 */
export function ColumnsMenu<TData extends RowData>({
  table,
  className,
  labels,
  icon,
}: {
  table: Table<SheetFeatures, TData>;
  className?: string;
  labels?: Partial<Pick<SheetLabels, 'columns'>>;
  /** An icon button named by the label, for the sheet's corner. */
  icon?: boolean;
}) {
  const own = useSheetLabels();
  const name = labels?.columns ?? own.columns;
  const id = useId();
  const anchor = `--sheet-columns-menu-${id.replace(/[^\w-]/g, '')}`;
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const columns = table.getAllLeafColumns();

  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-label={icon ? name : undefined}
        style={{ anchorName: anchor }}
        className={cx(
          icon
            ? 'relative inline-flex size-6 items-center justify-center rounded text-sheet-fg/40 hover:bg-sheet-fg/5 hover:text-sheet-fg dark:text-sheet-fg-dark/40 dark:hover:bg-sheet-fg-dark/5 dark:hover:text-sheet-fg-dark'
            : 'rounded-md border border-sheet-fg/10 px-2 py-1 text-sm text-sheet-fg hover:bg-sheet-fg/5 dark:border-sheet-fg-dark/10 dark:text-sheet-fg-dark dark:hover:bg-sheet-fg-dark/5',
          className,
        )}
      >
        {icon ? <Columns3 className="size-4" /> : name}
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="dialog"
        aria-label={name}
        onToggle={(event) => setOpen(event.newState === 'open')}
        onKeyDown={(event) => {
          // Closed here and marked handled, as the filter does.
          if (event.key !== 'Escape') return;
          event.preventDefault();
          panel.current?.hidePopover();
        }}
        style={{
          positionAnchor: anchor,
          positionArea: 'block-end span-inline-end',
          positionTryFallbacks: 'flip-inline',
        }}
        className="inset-auto m-0 mt-1 max-h-80 overflow-auto rounded-md border border-sheet-fg/10 bg-sheet-raised p-1 text-sm text-sheet-fg shadow-lg dark:border-sheet-fg-dark/10 dark:bg-sheet-raised-dark dark:text-sheet-fg-dark"
      >
        {open &&
          columns.map((column, index) => (
            <label
              key={column.id}
              className="flex items-center gap-2 rounded px-2 py-1 whitespace-nowrap hover:bg-sheet-fg/5 has-disabled:opacity-50 has-disabled:hover:bg-transparent dark:hover:bg-sheet-fg-dark/5"
            >
              <input
                type="checkbox"
                autoFocus={index === 0}
                checked={column.getIsVisible()}
                disabled={!column.getCanHide()}
                onChange={column.getToggleVisibilityHandler()}
                className="accent-sheet-accent"
              />
              {columnLabel(column)}
            </label>
          ))}
      </div>
    </>
  );
}
