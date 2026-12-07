'use client';

import { useContext, useRef } from 'react';
import type { RowData, Table } from '@tanstack/react-table';
import type { SheetFeatures } from '../hooks/use-sheet.js';
import { SheetColumn } from './sheet-column.js';
import { DraggedColumnContext } from './sheet-column-move.js';
import { SheetRowNumber } from './sheet-row-number.js';
import { SheetSpacerColumn } from './sheet-spacer-column.js';
import { sheetGrid } from './grid.js';
import { ColumnsMenu } from './sheet-columns-menu.js';
import { SheetWindowContext } from './sheet-window.js';

export type SheetHeaderProps<TData extends RowData> = {
  table: Table<SheetFeatures, TData>;
  /** Lets people move columns, as `Sheet`'s prop of the same name does. */
  enableColumnOrdering?: boolean;
  /** Adds pinning to each header's menu, as `Sheet`'s prop of the same name does. */
  enableColumnPinning?: boolean;
  /** Adds hiding to each header's menu, as `Sheet`'s prop of the same name does. */
  enableColumnHiding?: boolean;
};

export function SheetHeader<TData extends RowData>({
  table,
  enableColumnOrdering,
  enableColumnPinning,
  enableColumnHiding,
}: SheetHeaderProps<TData>) {
  // One per header, so a column dragged in one sheet can't land in another.
  const dragged = useRef<string | null>(null);
  const pinned = table.getIsSomeColumnsPinned('start');
  const windowing = useContext(SheetWindowContext);
  return (
    <DraggedColumnContext.Provider value={dragged}>
      <div
        role="rowgroup"
        className="sticky top-0 z-10 w-max min-w-full bg-sheet-bg dark:bg-sheet-bg-dark"
      >
        {table.getHeaderGroups().map((headerGroup, index) => (
          <div
            key={headerGroup.id}
            role="row"
            aria-rowindex={windowing ? index + 1 : undefined}
            className="grid"
            style={sheetGrid}
          >
            <SheetRowNumber isHeader pinned={pinned}>
              {/* The way back for a column hidden from its header. */}
              {enableColumnHiding && index === 0 && (
                <ColumnsMenu table={table} icon />
              )}
            </SheetRowNumber>
            {headerGroup.headers.map((header, idx) => (
              <SheetColumn
                key={header.id}
                header={header}
                isFirstCol={idx === 0}
                enableColumnOrdering={enableColumnOrdering}
                enableColumnPinning={enableColumnPinning}
                enableColumnHiding={enableColumnHiding}
              />
            ))}
            <SheetSpacerColumn isHeader />
          </div>
        ))}
      </div>
    </DraggedColumnContext.Provider>
  );
}
