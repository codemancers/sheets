'use client';

import { cx } from './cx.js';
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type ReactNode,
} from 'react';
import type { Row, RowData } from '@tanstack/react-table';
import type { SheetFeatures, SheetInstance } from '../hooks/use-sheet.js';
import { sheetColumnVars } from './grid.js';
import { SheetAddRow } from './sheet-add-row.js';
import { SheetEmpty } from './sheet-empty.js';
import { SheetLoading } from './sheet-loading.js';
import { SheetHeader } from './sheet-header.js';
import { AnnounceContext } from './sheet-column-move.js';
import type { SheetProps } from './sheet.js';
import { SheetWindowContext } from './sheet-window.js';
import { useEndReached } from './use-end-reached.js';
import {
  defaultSheetLabels,
  SheetLabelsProvider,
  type SheetLabels,
} from './labels.js';

const DEFAULT_ROW_HEIGHT = 32;

/** The same labels: the same keys, with the same value or function under each. */
function sameLabels(a?: Partial<SheetLabels>, b?: Partial<SheetLabels>) {
  if (a === b) return true;
  if (!a || !b) return false;
  const keys = Object.keys(a) as (keyof SheetLabels)[];
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.is(a[key], b[key]))
  );
}

/** What the shell hands the component that draws the rows. */
export type SheetBodyProps<TData extends RowData> = {
  rows: Row<SheetFeatures, TData>[];
  rowHeight: number;
  highlightedRowId?: string;
  openRowId?: string | null;
  cellStatus: SheetInstance<TData>['cellStatus'];
  rowChanges: SheetInstance<TData>['rowChanges'];
};

/**
 * Everything around the rows: the scroll container, the header, the loading
 * and empty states, the placeholder rows and the add row. `Body` draws the
 * rows. Internal: `ui/index.ts` doesn't export it, so the body slot isn't
 * public API. `windowed` is for a body that draws only the rows on screen.
 */
export function SheetShell<TData extends RowData>({
  Body,
  windowed = false,
  instance,
  className,
  rowHeight = DEFAULT_ROW_HEIGHT,
  isLoading = false,
  loadingState,
  emptyState,
  onAddRow,
  addRowDisabled,
  highlightedRowId,
  openRowId,
  labels,
  enableColumnOrdering,
  enableColumnPinning,
  enableColumnHiding,
  onEndReached,
  isLoadingMore = false,
  ref,
}: SheetProps<TData> & {
  Body: (props: SheetBodyProps<TData>) => ReactNode;
  windowed?: boolean;
}) {
  const { table, cellStatus, rowChanges } = instance;
  // Apps usually pass labels inline, a new object on every render. Keep the
  // merged labels while their values are the same, so the context changes
  // only when the text does, and a memoised component that reads it stays
  // still.
  const labelsRef = useRef<{
    given?: Partial<SheetLabels>;
    merged: SheetLabels;
  }>(undefined);
  if (!labelsRef.current || !sameLabels(labelsRef.current.given, labels)) {
    labelsRef.current = {
      given: labels,
      merged: labels
        ? { ...defaultSheetLabels, ...labels }
        : defaultSheetLabels,
    };
  }
  const text = labelsRef.current.merged;

  // Where a moved column went, for screen readers. Written straight to the
  // live region, after a short wait so the focus returning to the move
  // handle doesn't talk over it, as Chrome's drag-and-drop guide advises.
  const live = useRef<HTMLDivElement>(null);
  const announcing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const announce = useCallback((message: () => string) => {
    const region = live.current;
    if (!region) return;
    region.textContent = '';
    clearTimeout(announcing.current);
    announcing.current = setTimeout(() => {
      region.textContent = message();
    }, 500);
  }, []);
  useEffect(() => () => clearTimeout(announcing.current), []);

  // TanStack's advice for resizing: a drag changes no state the sheet renders
  // from (see useSheet), so the new widths go straight to the root's
  // --sheet-columns, which every row lays out on, and to the pinned columns'
  // offsets. The style below sets the same values when the sheet renders, for
  // server-rendered HTML and for columns being hidden, shown, moved or pinned.
  const rootRef = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => rootRef.current as HTMLDivElement, []);
  useLayoutEffect(() => {
    const writeColumnVars = () => {
      const root = rootRef.current;
      if (!root) return;
      for (const [name, value] of Object.entries(sheetColumnVars(table)))
        root.style.setProperty(name, value);
    };
    writeColumnVars();
    const { unsubscribe } = table.atoms.columnSizing.subscribe(writeColumnVars);
    return () => unsubscribe();
  }, [table]);
  const columns = sheetColumnVars(table) as CSSProperties;

  // Rows pinned with TanStack's row pinning, such as a new row being filled
  // in, stay at the top or bottom whatever the sort.
  const top = table.getTopRows();
  const center = table.getCenterRows();
  const bottom = table.getBottomRows();
  const rows =
    top.length || bottom.length ? [...top, ...center, ...bottom] : center;

  // With rows missing from the page, each row says where it is in the whole
  // table, and the table how many rows it has: -1 while more may come,
  // WAI-ARIA's value for a count that isn't known.
  const headerRows = table.getHeaderGroups().length;
  const windowing = useMemo(
    () => (windowed ? { headerRows, rowCount: rows.length } : null),
    [windowed, headerRows, rows.length],
  );
  const ariaRowCount =
    !windowed || isLoading || rows.length === 0
      ? undefined
      : onEndReached || isLoadingMore
        ? -1
        : headerRows + rows.length + (onAddRow ? 1 : 0);

  const onScroll = useEndReached(rootRef, {
    onEndReached,
    isLoading,
    isLoadingMore,
    rowCount: rows.length,
  });

  return (
    <SheetLabelsProvider value={text}>
      <AnnounceContext.Provider value={announce}>
        <SheetWindowContext.Provider value={windowing}>
          <div
            ref={rootRef}
            onScroll={onScroll}
            role="table"
            aria-rowcount={ariaRowCount}
            style={columns}
            className={cx(
              // Focus scrolls a cell clear of the pinned columns, except in a
              // pinned cell, which is always inside them and would scroll the
              // sheet back to the start.
              'flex h-full w-full scroll-ps-(--sheet-pinned-width) flex-col overflow-auto bg-sheet-bg has-[[data-pinned]:focus-within]:scroll-ps-0 text-sm text-sheet-fg dark:bg-sheet-bg-dark dark:text-sheet-fg-dark',
              className,
            )}
          >
            <SheetHeader
              table={table}
              enableColumnOrdering={enableColumnOrdering}
              enableColumnPinning={enableColumnPinning}
              enableColumnHiding={enableColumnHiding}
            />
            <div
              role="rowgroup"
              aria-busy={isLoading || undefined}
              // As wide as the columns, not the sheet, so pinned cells stay in
              // place however far it scrolls.
              className="flex w-max min-w-full flex-col"
            >
              {isLoading ? (
                (loadingState ?? (
                  <SheetLoading
                    columnCount={table.getVisibleLeafColumns().length}
                    rowHeight={rowHeight}
                  />
                ))
              ) : rows.length === 0 ? (
                <SheetEmpty>
                  {/* `emptyState` means there's no data. Here there is, but the
                  filters hide all of it. */}
                  {table.state.columnFilters.length > 0 ? (
                    <>
                      {text.noMatches}{' '}
                      <button
                        type="button"
                        onClick={() => table.setColumnFilters([])}
                        className="text-sheet-link hover:text-sheet-link-hover dark:text-sheet-link-dark dark:hover:text-sheet-link-hover-dark"
                      >
                        {text.clearFilters}
                      </button>
                    </>
                  ) : (
                    emptyState
                  )}
                </SheetEmpty>
              ) : (
                <>
                  <Body
                    rows={rows}
                    rowHeight={rowHeight}
                    highlightedRowId={highlightedRowId}
                    openRowId={openRowId}
                    cellStatus={cellStatus}
                    rowChanges={rowChanges}
                  />
                  {isLoadingMore && (
                    <SheetLoading
                      columnCount={table.getVisibleLeafColumns().length}
                      rowCount={2}
                      rowHeight={rowHeight}
                    />
                  )}
                </>
              )}
            </div>
            {!isLoading && onAddRow && (
              <SheetAddRow onClick={onAddRow} disabled={addRowDisabled} />
            )}
          </div>
        </SheetWindowContext.Provider>
        {/* Beside the table, which may hold only rows. */}
        {enableColumnOrdering && (
          <div ref={live} role="status" className="sr-only" />
        )}
      </AnnounceContext.Provider>
    </SheetLabelsProvider>
  );
}
