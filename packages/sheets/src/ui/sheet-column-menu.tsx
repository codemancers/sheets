'use client';

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import type { Column, RowData } from '@tanstack/react-table';
import type { SheetFeatures } from '../hooks/use-sheet.js';
import { columnLabel } from './column-order.js';
import { cx } from './cx.js';
import { Ellipsis } from './icons.js';
import { useSheetLabels } from './labels.js';

type SheetColumnMenuProps<TData extends RowData> = {
  column: Column<SheetFeatures, TData, unknown>;
  /** Offers to pin or unpin the column. */
  canPin: boolean;
  /** Offers to hide the column. */
  canHide: boolean;
  /** The menu's button, which the header clicks to open it on right-click. */
  buttonRef: RefObject<HTMLButtonElement | null>;
};

/**
 * A header's menu of things to do with its column: pin it, unpin it or hide
 * it. A native popover, like the filter's and the move handle's.
 */
export function SheetColumnMenu<TData extends RowData>({
  column,
  canPin,
  canHide,
  buttonRef: button,
}: SheetColumnMenuProps<TData>) {
  const labels = useSheetLabels();
  const id = useId();
  const anchor = `--sheet-column-menu-${id.replace(/[^\w-]/g, '')}`;
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const name = labels.columnMenu(columnLabel(column));
  const pinned = column.getIsPinned() !== false;

  // Pinning and unpinning re-render the header, and React may move this
  // button's element to reorder the columns, which drops its focus. Focus
  // goes back to it once the change is committed.
  const refocus = useRef(false);
  useLayoutEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    button.current?.focus({ preventScroll: true });
  });

  const items = [
    canPin && {
      label: pinned ? labels.unpinColumn : labels.pinColumn,
      onClick: () => {
        // Closed first, so React hears the popover close before the change
        // re-renders the header.
        panel.current?.hidePopover();
        refocus.current = true;
        column.pin(pinned ? false : 'start');
      },
    },
    canHide && {
      label: labels.hideColumn,
      onClick: () => {
        // Focus moves to the next column's menu button, or the previous one,
        // before the header goes, so it isn't lost with it.
        const row = button.current?.closest('[role="row"]');
        const buttons = Array.from(
          row?.querySelectorAll<HTMLElement>('[data-sheet-column-menu]') ?? [],
        );
        const index = buttons.findIndex((other) => other === button.current);
        panel.current?.hidePopover();
        (buttons[index + 1] ?? buttons[index - 1])?.focus({
          preventScroll: true,
        });
        column.toggleVisibility(false);
      },
    },
  ].filter((item) => item !== false);

  return (
    <>
      <button
        ref={button}
        type="button"
        data-sheet-column-menu=""
        popoverTarget={id}
        aria-label={name}
        style={{ anchorName: anchor }}
        className={cx(
          'inline-flex size-6 items-center justify-center text-sheet-fg/30 hover:text-sheet-fg dark:text-sheet-fg-dark/30 dark:hover:text-sheet-fg-dark',
          open
            ? 'opacity-100'
            : 'opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100',
        )}
      >
        <Ellipsis className="size-3" />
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
          positionArea: 'block-end span-inline-start',
          positionTryFallbacks: 'flip-inline',
        }}
        className="inset-auto m-0 mt-1 rounded-md border border-sheet-fg/10 bg-sheet-raised p-1 text-sm font-normal text-sheet-fg normal-case shadow-lg dark:border-sheet-fg-dark/10 dark:bg-sheet-raised-dark dark:text-sheet-fg-dark"
      >
        {open &&
          items.map((item, index) => (
            <button
              key={item.label}
              type="button"
              autoFocus={index === 0}
              onClick={item.onClick}
              className="block w-full rounded px-2 py-1 text-start whitespace-nowrap hover:bg-sheet-fg/5 dark:hover:bg-sheet-fg-dark/5"
            >
              {item.label}
            </button>
          ))}
      </div>
    </>
  );
}
