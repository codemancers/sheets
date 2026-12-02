import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { memo, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  createColumnHelper,
  type ColumnSizingState,
  type ColumnVisibilityState,
} from '@tanstack/react-table';
import { textFilter } from '../hooks/filters.js';
import { useSheet, type SheetFeatures } from '../hooks/use-sheet.js';
import { Sheet } from './sheet.js';
import { SheetEditableTextCell } from './cells/editable-text-cell.js';
import { useSheetLabels, type SheetLabels } from './labels.js';

type Row = { id: number; name: string };
const columnHelper = createColumnHelper<SheetFeatures, Row>();

function TestSheet({
  data,
  isLoading = false,
}: {
  data: Row[];
  isLoading?: boolean;
}) {
  const sheet = useSheet({
    columns: columnHelper.columns([
      columnHelper.accessor('name', { header: 'Name' }),
    ]),
    data,
    getRowId: (row) => String(row.id),
  });

  return (
    <Sheet instance={sheet} isLoading={isLoading} emptyState="No rows yet." />
  );
}

describe('Sheet', () => {
  it('renders the empty state inside the sheet shell', () => {
    render(<TestSheet data={[]} />);

    expect(screen.getByText('No rows yet.')).toBeTruthy();
    expect(screen.getByRole('table')).toBeTruthy();
  });

  it('renders the loading state inside the sheet shell', () => {
    render(<TestSheet data={[]} isLoading />);

    expect(screen.getByRole('rowgroup', { busy: true })).toBeTruthy();
    expect(screen.getAllByRole('row').length).toBeGreaterThan(0);
  });

  // An inline columns array is rebuilt on every render. That must not remount
  // the cells, or any open editor closes and loses what was typed.
  it('keeps an open editor through a render that rebuilds the columns', () => {
    function InlineColumnsSheet() {
      const sheet = useSheet({
        columns: columnHelper.columns([
          columnHelper.accessor('name', {
            header: 'Name',
            cell: ({ row }) => (
              <SheetEditableTextCell value={row.original.name} />
            ),
          }),
        ]),
        data: [{ id: 1, name: 'Alpha' }],
        getRowId: (row) => String(row.id),
      });
      return <Sheet instance={sheet} />;
    }
    const { rerender } = render(<InlineColumnsSheet />);

    fireEvent.click(screen.getByRole('button', { name: 'Alpha' }));
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Alph' },
    });
    rerender(<InlineColumnsSheet />);

    expect(screen.getByRole('textbox')).toHaveProperty('value', 'Alph');
  });

  it('renders a column without a cell renderer as a padded text cell', () => {
    render(<TestSheet data={[{ id: 1, name: 'Alpha' }]} />);

    expect(screen.getByText('Alpha').className).toContain('truncate');
  });

  it('renders function headers, and group headers spanning their columns', () => {
    type Row = { id: string; a: string; b: string; c: string };
    const columnHelper = createColumnHelper<SheetFeatures, Row>();
    function GroupedSheet() {
      const sheet = useSheet({
        columns: columnHelper.columns([
          columnHelper.group({
            id: 'group',
            header: 'Group',
            columns: columnHelper.columns([
              columnHelper.accessor('a', { header: 'A' }),
              columnHelper.accessor('b', { header: () => <em>B</em> }),
            ]),
          }),
          columnHelper.accessor('c', { header: 'C' }),
        ]),
        data: [{ id: '1', a: 'Alpha', b: 'Beta', c: 'Gamma' }],
        getRowId: (row) => row.id,
      });
      return <Sheet instance={sheet} />;
    }
    render(<GroupedSheet />);

    expect(
      screen.getByRole('columnheader', { name: 'Group' }).style.gridColumn,
    ).toBe('span 2');
    expect(screen.getByText('B').tagName).toBe('EM');
    const [head] = screen.getAllByRole('rowgroup');
    expect(within(head).getAllByRole('row')).toHaveLength(2);
  });

  it('marks the row open in a drawer as the current one', () => {
    function OpenRowSheet() {
      const sheet = useSheet({
        columns: columnHelper.columns([
          columnHelper.accessor('name', { header: 'Name' }),
        ]),
        data: [
          { id: 1, name: 'Alpha' },
          { id: 2, name: 'Beta' },
        ],
        getRowId: (row) => String(row.id),
      });
      return <Sheet instance={sheet} openRowId="2" />;
    }
    render(<OpenRowSheet />);

    const [, alpha, beta] = screen.getAllByRole('row');
    expect(alpha.getAttribute('aria-current')).toBeNull();
    expect(beta.getAttribute('aria-current')).toBe('true');
  });

  // A new row being filled in is pinned to the bottom with TanStack's row
  // pinning, so a sort can't move it away from the add-row button.
  describe('pinned rows', () => {
    const rowPinning = { top: [], bottom: ['new'] };

    function PinnedRowSheet({ data }: { data: Row[] }) {
      const sheet = useSheet({
        columns: columnHelper.columns([
          columnHelper.accessor('name', { header: 'Name' }),
        ]),
        data,
        getRowId: (row) => (row.id === 0 ? 'new' : String(row.id)),
        state: { rowPinning },
        initialState: { sorting: [{ id: 'name', desc: false }] },
      });
      return <Sheet instance={sheet} emptyState="No rows yet." />;
    }

    it('keeps a bottom-pinned row last, whatever the sort', () => {
      render(
        <PinnedRowSheet
          data={[
            { id: 1, name: 'Gamma' },
            { id: 0, name: '' },
            { id: 2, name: 'Alpha' },
          ]}
        />,
      );

      const [, ...rows] = screen.getAllByRole('row');
      expect(rows.map((row) => row.textContent)).toEqual([
        '1Alpha',
        '2Gamma',
        '3',
      ]);
    });

    it('shows a pinned row instead of the empty state', () => {
      render(<PinnedRowSheet data={[{ id: 0, name: '' }]} />);

      expect(screen.queryByText('No rows yet.')).toBeNull();
      expect(screen.getAllByRole('row')).toHaveLength(2);
    });
  });

  describe('accessibility', () => {
    function EditableSheet({
      isLoading = false,
      labels,
    }: {
      isLoading?: boolean;
      labels?: Partial<SheetLabels>;
    }) {
      const sheet = useSheet({
        columns: columnHelper.columns([
          columnHelper.accessor('name', {
            header: 'Name',
            size: 200,
            cell: ({ row }) => (
              <SheetEditableTextCell value={row.original.name} />
            ),
          }),
        ]),
        data: [{ id: 1, name: 'Alpha' }],
        getRowId: (row) => String(row.id),
      });
      return (
        <Sheet
          instance={sheet}
          isLoading={isLoading}
          labels={labels}
          onAddRow={() => undefined}
        />
      );
    }

    it('names the row-number column', () => {
      render(<EditableSheet />);

      expect(screen.getByRole('columnheader', { name: 'Row' })).toBeTruthy();
    });

    it('announces the sort order on the column header', () => {
      render(<EditableSheet />);
      const header = screen.getByRole('columnheader', { name: /Name/ });
      expect(header.getAttribute('aria-sort')).toBe('none');

      fireEvent.click(screen.getByRole('button', { name: 'Sort Name' }));

      expect(header.getAttribute('aria-sort')).toBe('ascending');
    });

    it('resizes a column from the keyboard', () => {
      render(<EditableSheet />);
      const handle = screen.getByRole('separator', { name: 'Resize Name' });
      expect(handle.getAttribute('aria-valuenow')).toBe('200');

      fireEvent.keyDown(handle, { key: 'ArrowRight' });
      expect(handle.getAttribute('aria-valuenow')).toBe('210');

      fireEvent.keyDown(handle, { key: 'ArrowLeft', shiftKey: true });
      expect(handle.getAttribute('aria-valuenow')).toBe('160');

      fireEvent.doubleClick(handle);
      expect(handle.getAttribute('aria-valuenow')).toBe('200');
    });

    it('names the editor after its column', () => {
      render(<EditableSheet />);

      fireEvent.click(screen.getByRole('button', { name: 'Alpha' }));

      expect(screen.getByRole('textbox', { name: 'Name' })).toBeTruthy();
    });

    it.each(['Enter', 'Escape'])(
      'returns focus to the cell when %s closes the editor',
      (key) => {
        render(<EditableSheet />);
        fireEvent.click(screen.getByRole('button', { name: 'Alpha' }));

        fireEvent.keyDown(screen.getByRole('textbox'), { key });

        expect(document.activeElement).toBe(
          screen.getByRole('button', { name: 'Alpha' }),
        );
      },
    );

    it('marks the rows busy while loading, hiding the placeholders', () => {
      render(<EditableSheet isLoading />);

      expect(screen.getByRole('rowgroup', { busy: true })).toBeTruthy();
      // Only the header row: the skeleton rows are hidden.
      expect(screen.getAllByRole('row')).toHaveLength(1);
    });

    it('puts the add-row button in a row of the table', () => {
      render(<EditableSheet />);

      const cell = screen
        .getByRole('button', { name: 'Add row' })
        .closest('[role="cell"]');
      expect(cell?.parentElement?.getAttribute('role')).toBe('row');
    });

    it('renders its own text from labels', () => {
      render(
        <EditableSheet
          labels={{
            rowNumber: 'Fila',
            sort: (column) => `Ordenar ${column}`,
            resize: (column) => `Redimensionar ${column}`,
            width: (pixels) => `${pixels} píxeles`,
            addRow: 'Añadir fila',
          }}
        />,
      );

      expect(screen.getByRole('columnheader', { name: 'Fila' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Ordenar Name' })).toBeTruthy();
      expect(
        screen
          .getByRole('separator', { name: 'Redimensionar Name' })
          .getAttribute('aria-valuetext'),
      ).toBe('200 píxeles');
      expect(screen.getByRole('button', { name: 'Añadir fila' })).toBeTruthy();
    });

    it('shows the empty label in a cell of the table', () => {
      function EmptySheet() {
        const sheet = useSheet({
          columns: columnHelper.columns([columnHelper.accessor('name', {})]),
          data: [],
        });
        return <Sheet instance={sheet} labels={{ empty: 'Sin datos' }} />;
      }
      render(<EmptySheet />);

      expect(screen.getByRole('cell').textContent).toBe('Sin datos');
    });
  });

  // Apps usually pass labels inline, a new object on every render. The merged
  // labels must stay the same object, or a memoised component that reads
  // them re-renders whenever the app does.
  it('keeps a memoised label reader still when labels are inline', () => {
    const labelReads = vi.fn();
    const ReadsLabels = memo(function ReadsLabels() {
      useSheetLabels();
      labelReads();
      return null;
    });
    const columns = columnHelper.columns([
      columnHelper.accessor('name', {
        header: 'Name',
        cell: () => <ReadsLabels />,
      }),
    ]);
    const data = [{ id: 1, name: 'Alpha' }];
    function LabelledSheet() {
      const sheet = useSheet({
        columns,
        data,
        getRowId: (row) => String(row.id),
      });
      return <Sheet instance={sheet} labels={{ addRow: 'Inline label' }} />;
    }
    const { rerender } = render(<LabelledSheet />);
    const before = labelReads.mock.calls.length;

    rerender(<LabelledSheet />);

    expect(labelReads.mock.calls.length).toBe(before);
  });

  it('updates its labels when their values change', () => {
    function LabelledSheet({ addRow }: { addRow: string }) {
      const sheet = useSheet({
        columns: columnHelper.columns([
          columnHelper.accessor('name', { header: 'Name' }),
        ]),
        data: [],
      });
      return <Sheet instance={sheet} onAddRow={vi.fn()} labels={{ addRow }} />;
    }
    const { rerender } = render(<LabelledSheet addRow="Old label" />);

    rerender(<LabelledSheet addRow="New label" />);

    expect(screen.getByRole('button', { name: 'New label' })).toBeTruthy();
  });

  // Tests in apps can find the highlighted row without asserting on a class.
  it('says when the filters hide every row, and clears them', () => {
    function FilteredSheet() {
      const sheet = useSheet({
        columns: columnHelper.columns([
          columnHelper.accessor('name', {
            header: 'Name',
            filterFn: textFilter,
          }),
        ]),
        data: [{ id: 1, name: 'Alpha' }],
        getRowId: (row) => String(row.id),
        initialState: { columnFilters: [{ id: 'name', value: 'zzz' }] },
      });
      return <Sheet instance={sheet} emptyState="No rows yet." />;
    }
    render(<FilteredSheet />);

    expect(screen.queryByText('No rows yet.')).toBeNull();
    expect(screen.getByText(/No rows match the filters\./)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(screen.getByText('Alpha')).toBeTruthy();
  });

  it('marks the highlighted row with data-highlighted', () => {
    function HighlightedSheet() {
      const sheet = useSheet({
        columns: columnHelper.columns([
          columnHelper.accessor('name', { header: 'Name' }),
        ]),
        data: [
          { id: 1, name: 'Alpha' },
          { id: 2, name: 'Beta' },
        ],
        getRowId: (row) => String(row.id),
      });
      return <Sheet instance={sheet} highlightedRowId="2" />;
    }
    render(<HighlightedSheet />);

    const [, alpha, beta] = screen.getAllByRole('row');
    expect(alpha.hasAttribute('data-highlighted')).toBe(false);
    expect(beta.getAttribute('data-highlighted')).toBe('true');
  });

  // TanStack's advice for resizing: a drag re-renders only the handle, and
  // the new widths go straight to the root's --sheet-columns.
  it('does not re-render the sheet or its rows while a column is dragged', async () => {
    const sheetRenders = vi.fn();
    const cellRenders = vi.fn();
    const columns = columnHelper.columns([
      columnHelper.accessor('name', {
        header: 'Name',
        size: 200,
        cell: ({ getValue }) => {
          cellRenders();
          return getValue();
        },
      }),
    ]);
    const data = [{ id: 1, name: 'Alpha' }];
    function DragSheet() {
      sheetRenders();
      const sheet = useSheet({
        columns,
        data,
        getRowId: (row) => String(row.id),
      });
      return <Sheet instance={sheet} />;
    }
    render(<DragSheet />);
    const handle = screen.getByRole('separator', { name: 'Resize Name' });
    const root = screen.getByRole('table');

    fireEvent.mouseDown(handle, { clientX: 100 });
    const sheetsBefore = sheetRenders.mock.calls.length;
    const cellsBefore = cellRenders.mock.calls.length;
    fireEvent.mouseMove(document, { clientX: 140 });
    fireEvent.mouseMove(document, { clientX: 180 });
    await act(
      () => new Promise<void>((done) => requestAnimationFrame(() => done())),
    );

    expect(root.style.getPropertyValue('--sheet-columns')).toBe(
      '40px 280px 1fr',
    );
    expect(handle.getAttribute('aria-valuenow')).toBe('280');
    expect(sheetRenders.mock.calls.length).toBe(sheetsBefore);
    expect(cellRenders.mock.calls.length).toBe(cellsBefore);

    fireEvent.mouseUp(document, { clientX: 180 });
  });

  describe('when the app controls the state', () => {
    type Row = { id: string; a: string; b: string };
    const columnHelper = createColumnHelper<SheetFeatures, Row>();
    const columns = columnHelper.columns([
      columnHelper.accessor('a', { header: 'A', size: 200 }),
      columnHelper.accessor('b', { header: 'B', size: 300 }),
    ]);
    const data = [{ id: '1', a: 'Alpha', b: 'Beta' }];

    it('lays the columns out on the widths it holds', () => {
      function ControlledSheet() {
        const [columnSizing, setColumnSizing] = useState<ColumnSizingState>({});
        const sheet = useSheet({
          columns,
          data,
          state: { columnSizing },
          onColumnSizingChange: setColumnSizing,
        });
        return <Sheet instance={sheet} />;
      }
      render(<ControlledSheet />);
      const handle = screen.getByRole('separator', { name: 'Resize A' });

      fireEvent.keyDown(handle, { key: 'ArrowRight' });

      expect(handle.getAttribute('aria-valuenow')).toBe('210');
      expect(
        screen.getByRole('table').style.getPropertyValue('--sheet-columns'),
      ).toBe('40px 210px 300px 1fr');
    });

    it('lays the columns out on the ones it shows', () => {
      function ControlledSheet() {
        const [columnVisibility, setColumnVisibility] =
          useState<ColumnVisibilityState>({});
        const sheet = useSheet({
          columns,
          data,
          state: { columnVisibility },
          onColumnVisibilityChange: setColumnVisibility,
        });
        return (
          <>
            <button
              type="button"
              onClick={() => setColumnVisibility({ a: false })}
            >
              Hide A
            </button>
            <Sheet instance={sheet} />
          </>
        );
      }
      render(<ControlledSheet />);

      fireEvent.click(screen.getByRole('button', { name: 'Hide A' }));

      expect(
        screen.getByRole('table').style.getPropertyValue('--sheet-columns'),
      ).toBe('40px 300px 1fr');
    });
  });
});
