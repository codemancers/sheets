'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
} from 'react';
import {
  defaultRangeExtractor,
  useVirtualizer,
  type Range,
} from '@tanstack/react-virtual';
import type { RowData } from '@tanstack/react-table';
import type { SheetProps } from '../ui/sheet.js';
import { SheetRow } from '../ui/sheet-row.js';
import { SheetShell, type SheetBodyProps } from '../ui/sheet-shell.js';

/**
 * The sheet's height, in rows, until it's measured, as on the server. The
 * rows that fill it, and those drawn ahead, are in the server's HTML.
 */
const ASSUMED_ROWS_IN_VIEW = 20;

/**
 * `Sheet`, drawing only the rows on screen, with TanStack Virtual: for lists
 * of thousands of rows. It takes the same props and needs a bounded height
 * to scroll in.
 */
export function VirtualSheet<TData extends RowData>(props: SheetProps<TData>) {
  return <SheetShell {...props} Body={VirtualRows} windowed />;
}

function VirtualRows<TData extends RowData>({
  rows,
  rowHeight,
  highlightedRowId,
  openRowId,
  cellStatus,
  rowChanges,
}: SheetBodyProps<TData>) {
  const body = useRef<HTMLDivElement>(null);
  // The sheet's root is what scrolls. Its ref is attached after these rows'
  // layout effects run, where TanStack Virtual looks for it, so it's found
  // from the rows' own element instead.
  const getScrollElement = useCallback(
    () => body.current?.closest<HTMLElement>('[role="table"]') ?? null,
    [],
  );

  // The sticky header is above the rows, in the same scroller: the rows start
  // below it, and a row scrolled to stays clear of it.
  const [headerHeight, setHeaderHeight] = useState(0);
  useLayoutEffect(() => {
    const header = getScrollElement()?.querySelector('[role="rowgroup"]');
    if (!header) return;
    const measure = () =>
      setHeaderHeight(header.getBoundingClientRect().height);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => observer.disconnect();
  }, [getScrollElement]);

  // A row with focus in it, such as an open editor, stays drawn however far
  // the sheet scrolls from it.
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const focusedIndex =
    focusedId === null ? -1 : rows.findIndex((row) => row.id === focusedId);
  const rangeExtractor = useCallback(
    (range: Range) => {
      const drawn = defaultRangeExtractor(range);
      return focusedIndex < 0 || drawn.includes(focusedIndex)
        ? drawn
        : [...drawn, focusedIndex].sort((a, b) => a - b);
    },
    [focusedIndex],
  );
  const followFocus = (event: FocusEvent<HTMLDivElement>) => {
    const index = (event.target as HTMLElement)
      .closest('[data-index]')
      ?.getAttribute('data-index');
    setFocusedId(index == null ? null : (rows[Number(index)]?.id ?? null));
  };
  const dropFocus = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null))
      setFocusedId(null);
  };

  const getItemKey = useCallback(
    (index: number) => rows[index]?.id ?? index,
    [rows],
  );
  const estimateSize = useCallback(() => rowHeight, [rowHeight]);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement,
    estimateSize,
    getItemKey,
    overscan: 5,
    scrollMargin: headerHeight,
    scrollPaddingStart: headerHeight,
    initialRect: { width: 0, height: ASSUMED_ROWS_IN_VIEW * rowHeight },
    rangeExtractor,
    // TanStack Virtual's advice for React 19.
    useFlushSync: false,
  });

  // A highlighted row is scrolled to once, as soon as it's among the rows,
  // which may be after it's highlighted. It doesn't scroll itself here.
  const scrolledTo = useRef<string | undefined>(undefined);
  const highlightIndex =
    highlightedRowId === undefined
      ? -1
      : rows.findIndex((row) => row.id === highlightedRowId);
  useEffect(() => {
    if (highlightedRowId === undefined) {
      scrolledTo.current = undefined;
      return;
    }
    if (highlightIndex < 0 || scrolledTo.current === highlightedRowId) return;
    scrolledTo.current = highlightedRowId;
    virtualizer.scrollToIndex(highlightIndex, { align: 'center' });
  }, [highlightedRowId, highlightIndex, virtualizer]);

  const margin = virtualizer.options.scrollMargin;
  return (
    <div
      ref={body}
      onFocus={followFocus}
      onBlur={dropFocus}
      className="relative"
      style={{ height: virtualizer.getTotalSize() }}
    >
      {virtualizer.getVirtualItems().map((item) => {
        const row = rows[item.index];
        return (
          <div
            key={item.key}
            data-index={item.index}
            ref={virtualizer.measureElement}
            // Placed with `top`, not a transform: a transform makes each row
            // a stacking context, and a row would cover the error tooltip of
            // the row above.
            className="absolute start-0 w-max min-w-full"
            style={{ top: item.start - margin }}
          >
            <SheetRow
              row={row}
              rowIndex={item.index}
              rowHeight={rowHeight}
              highlight={highlightedRowId === row.id}
              open={openRowId === row.id}
              cellStatus={cellStatus}
              rowChanges={rowChanges}
            />
          </div>
        );
      })}
    </div>
  );
}
