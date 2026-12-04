'use client';

import {
  ArrowsUpDownIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  FunnelIcon,
} from './icons.js';
import { cx } from './cx.js';
import { useContext, useRef, useState, type DragEvent } from 'react';
import {
  flexRender,
  Subscribe,
  type Header,
  type RowData,
} from '@tanstack/react-table';
import type { SheetFeatures } from '../hooks/use-sheet.js';
import {
  canDropOn,
  columnLabel,
  moveTargets,
  type MoveSide,
} from './column-order.js';
import { useSheetLabels } from './labels.js';
import { columnFilterKind, SheetColumnFilter } from './sheet-column-filter.js';
import { SheetColumnMenu } from './sheet-column-menu.js';
import { pinnedCell } from './grid.js';
import {
  DraggedColumnContext,
  SheetColumnMove,
  useMoveColumn,
} from './sheet-column-move.js';

/** Pixels per arrow key on the resize handle; Shift moves five steps. */
const RESIZE_STEP = 10;

/**
 * Before or after the header under the pointer: the half nearer the start of
 * the line, which is the right half when right to left, means before.
 */
function dropSide(event: DragEvent<HTMLElement>): MoveSide {
  const box = event.currentTarget.getBoundingClientRect();
  const leftHalf = event.clientX < box.left + box.width / 2;
  const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
  return leftHalf !== rtl ? 'before' : 'after';
}

export type SheetColumnProps<TData extends RowData> = {
  header: Header<SheetFeatures, TData, unknown>;
  isFirstCol?: boolean;
  className?: string;
  /** Gives the column a move handle, and takes other columns dropped on it. */
  enableColumnOrdering?: boolean;
  /** Offers to pin the column from its menu, outside a group. */
  enableColumnPinning?: boolean;
  /** Offers to hide the column from its menu. */
  enableColumnHiding?: boolean;
};

export function SheetColumn<TData extends RowData>({
  header,
  isFirstCol,
  className,
  enableColumnOrdering = false,
  enableColumnPinning = false,
  enableColumnHiding = false,
}: SheetColumnProps<TData>) {
  const labels = useSheetLabels();
  const dragged = useContext(DraggedColumnContext);
  const move = useMoveColumn();
  const [drop, setDrop] = useState<MoveSide | null>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const column = header.column;
  // Group headers span their leaf columns; empty slots above a leaf column
  // that has no group (placeholders) render as blank header space.
  const span =
    header.colSpan > 1 ? { gridColumn: `span ${header.colSpan}` } : undefined;
  const pinned = pinnedCell(column);
  const style = span ?? pinned.style;
  const borders = cx(
    'border-e border-b border-e-sheet-fg/5 border-b-sheet-fg/10 dark:border-e-sheet-fg-dark/5 dark:border-b-sheet-fg-dark/10',
    isFirstCol && 'border-s border-s-sheet-fg/5 dark:border-s-sheet-fg-dark/5',
    pinned.className,
  );

  if (header.isPlaceholder) {
    return (
      <div
        aria-hidden="true"
        style={style}
        data-pinned={pinned.pinned || undefined}
        className={borders}
      />
    );
  }

  const label = columnLabel(column);
  const isLeaf = header.subHeaders.length === 0;

  const sort = column.getIsSorted();
  const canSort = column.getCanSort();
  const filterKind = columnFilterKind(column);
  const table = header.getContext().table;
  const minSize = column.columnDef.minSize ?? 0;

  const targets =
    enableColumnOrdering && isLeaf ? moveTargets(table, column) : {};
  const canMove = Boolean(targets.before || targets.after);
  // The menu pins only columns outside a group: pinning one column of a
  // group would split the group's header.
  const canPin =
    enableColumnPinning && isLeaf && !column.parent && column.getCanPin();
  const canHide = enableColumnHiding && isLeaf && column.getCanHide();
  // The column being dragged, when it can land next to this one.
  const draggedHere = () => {
    const id = enableColumnOrdering ? dragged.current : null;
    const from = id ? table.getColumn(id) : undefined;
    return from && canDropOn(table, from, column) ? from : undefined;
  };

  // The width when the key is pressed: resizing doesn't re-render this header.
  const resizeBy = (delta: number) =>
    table.setColumnSizing((sizing) => ({
      ...sizing,
      [column.id]: Math.max(minSize, header.getSize() + delta),
    }));

  return (
    <div
      role="columnheader"
      style={style}
      data-pinned={pinned.pinned || undefined}
      aria-sort={
        sort === 'asc'
          ? 'ascending'
          : sort === 'desc'
            ? 'descending'
            : canSort
              ? 'none'
              : undefined
      }
      onContextMenu={(event) => {
        // Right-click, or the context menu key, opens the column's menu, as
        // in a spreadsheet. Through its button, focused first, so focus goes
        // back to the button when the menu closes. Headers without a menu
        // keep the browser's own, and so do the header's own popovers, such
        // as a text filter, which are inside it.
        const button = menuButton.current;
        if (
          !button ||
          (event.target instanceof Element && event.target.closest('[popover]'))
        )
          return;
        event.preventDefault();
        const open = () => {
          button.focus({ preventScroll: true });
          button.click();
        };
        // On macOS and Linux this fires while the mouse button is still down,
        // and releasing it outside the menu would close it again, so it opens
        // on release. Windows and the keyboard fire it with nothing pressed.
        // A cancelled pointer, such as a touch turned into a scroll, opens
        // nothing.
        if (event.buttons) {
          const released = new AbortController();
          const listen = { once: true, signal: released.signal };
          window.addEventListener(
            'pointerup',
            () => {
              released.abort();
              open();
            },
            listen,
          );
          window.addEventListener(
            'pointercancel',
            () => released.abort(),
            listen,
          );
        } else open();
      }}
      onDragOver={(event) => {
        if (!draggedHere()) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setDrop(dropSide(event));
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setDrop(null);
      }}
      onDrop={(event) => {
        const from = draggedHere();
        if (!from) return;
        // Moved on drop, not when the drag ends, so Escape moves nothing.
        event.preventDefault();
        setDrop(null);
        move(table, from, column, dropSide(event));
      }}
      className={cx(
        'group relative flex items-center justify-between px-2 py-1.5 text-xs font-medium text-sheet-muted select-none dark:text-sheet-muted-dark',
        borders,
        className,
      )}
    >
      <div className="flex items-center gap-1 uppercase">
        <span className="truncate">
          {flexRender(column.columnDef.header, header.getContext())}
        </span>
        {sort === 'asc' && <ChevronUpIcon className="size-3" />}
        {sort === 'desc' && <ChevronDownIcon className="size-3" />}
        {column.getIsFiltered() && (
          <>
            {/* A column with a filter control shows this on its button. */}
            {!filterKind && <FunnelIcon className="size-3" />}
            <span className="sr-only">{labels.filtered}</span>
          </>
        )}
      </div>
      {drop && (
        <span
          aria-hidden="true"
          className={cx(
            'pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-sheet-accent',
            drop === 'before' ? 'start-0' : 'end-0',
          )}
        />
      )}
      {(canSort || filterKind || canMove || canPin || canHide) && (
        <div className="flex shrink-0 items-center gap-1">
          {canSort && (
            <button
              type="button"
              onClick={column.getToggleSortingHandler()}
              className="text-sheet-fg/30 opacity-0 transition-opacity group-hover:opacity-100 hover:text-sheet-fg focus-visible:opacity-100 dark:text-sheet-fg-dark/30 dark:hover:text-sheet-fg-dark"
              aria-label={labels.sort(label)}
            >
              <ArrowsUpDownIcon className="size-3" />
            </button>
          )}
          {filterKind && (
            <SheetColumnFilter
              column={column}
              kind={filterKind}
              label={label}
            />
          )}
          {canMove && <SheetColumnMove header={header} targets={targets} />}
          {(canPin || canHide) && (
            <SheetColumnMenu
              column={column}
              canPin={canPin}
              canHide={canHide}
              buttonRef={menuButton}
            />
          )}
        </div>
      )}
      {isLeaf && column.getCanResize() && (
        // Only the handle follows a resize, for its width and highlight:
        // TanStack's advice for resizing. A header's `table` is the core
        // table, so this is the standalone `Subscribe`.
        <Subscribe
          source={table.store}
          selector={(state) => ({
            width: state.columnSizing[column.id],
            resizing: state.columnResizing.isResizingColumn === column.id,
          })}
        >
          {({ resizing }) => {
            const size = header.getSize();
            return (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label={labels.resize(label)}
                aria-valuenow={size}
                aria-valuemin={minSize}
                aria-valuetext={labels.width(size)}
                tabIndex={0}
                onMouseDown={header.getResizeHandler()}
                onTouchStart={header.getResizeHandler()}
                onDoubleClick={() => column.resetSize()}
                onKeyDown={(event) => {
                  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')
                    return;
                  event.preventDefault();
                  // The arrow pointing away from the column widens it, so
                  // the keys flip in right-to-left layouts.
                  const widen =
                    table.options.columnResizeDirection === 'rtl'
                      ? 'ArrowLeft'
                      : 'ArrowRight';
                  const step = event.shiftKey ? RESIZE_STEP * 5 : RESIZE_STEP;
                  resizeBy(event.key === widen ? step : -step);
                }}
                className={cx(
                  'absolute top-0 end-0 h-full w-1 cursor-col-resize touch-none outline-none select-none focus-visible:bg-sheet-accent',
                  resizing
                    ? 'bg-sheet-accent'
                    : 'hover:bg-sheet-fg/20 dark:hover:bg-sheet-fg-dark/20',
                )}
              />
            );
          }}
        </Subscribe>
      )}
    </div>
  );
}
