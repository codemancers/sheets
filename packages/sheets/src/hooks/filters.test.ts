import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createColumnHelper } from '@tanstack/react-table';
import { textFilter, valuesFilter } from './filters.js';
import { useSheet, type SheetFeatures } from './use-sheet.js';

type Row = { id: string; name: string; category: string };

const columnHelper = createColumnHelper<SheetFeatures, Row>();
const columns = columnHelper.columns([
  columnHelper.accessor('name', { filterFn: textFilter }),
  columnHelper.accessor('category', { filterFn: valuesFilter }),
]);
const rows: Row[] = [
  { id: '1', name: 'Alpha', category: 'A' },
  { id: '2', name: 'Beta', category: 'B' },
  { id: '3', name: 'alphabet', category: 'AB' },
];

function filterBy(columnId: string, value: unknown) {
  const { result } = renderHook(() =>
    useSheet({ columns, data: rows, getRowId: (row) => row.id }),
  );
  act(() => result.current.table.getColumn(columnId)?.setFilterValue(value));
  return {
    ids: result.current.table.getRowModel().rows.map((row) => row.id),
    filters: result.current.table.state.columnFilters,
  };
}

describe('textFilter', () => {
  it('keeps the rows that contain the text, ignoring case', () => {
    expect(filterBy('name', 'ALPHA').ids).toEqual(['1', '3']);
  });

  it('drops the filter when the text is cleared', () => {
    expect(filterBy('name', '').filters).toEqual([]);
  });
});

describe('valuesFilter', () => {
  it('keeps the rows whose value is one of the picked values', () => {
    expect(filterBy('category', ['A', 'B']).ids).toEqual(['1', '2']);
  });

  it('matches whole values, not parts of them', () => {
    expect(filterBy('category', ['B']).ids).toEqual(['2']);
  });

  it('drops the filter when nothing is picked', () => {
    const { ids, filters } = filterBy('category', []);

    expect(filters).toEqual([]);
    expect(ids).toEqual(['1', '2', '3']);
  });
});
