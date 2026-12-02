import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import { createColumnHelper } from '@tanstack/react-table';
import { textFilter, valuesFilter } from '../hooks/filters.js';
import {
  useSheet,
  type SheetFeatures,
  type UseSheetOptions,
} from '../hooks/use-sheet.js';
import { Sheet } from './sheet.js';

type Row = { id: string; name: string; category: string; number: number };
const columnHelper = createColumnHelper<SheetFeatures, Row>();
const columns = columnHelper.columns([
  columnHelper.accessor('name', { header: 'Name', filterFn: textFilter }),
  columnHelper.accessor('category', {
    header: 'Category',
    filterFn: valuesFilter,
  }),
  columnHelper.accessor('number', { header: 'Number' }),
]);
const rows: Row[] = [
  { id: '1', name: 'Alpha', category: 'A', number: 1 },
  { id: '2', name: 'Beta', category: 'B', number: 2 },
  { id: '3', name: 'Gamma', category: 'A', number: 3 },
];

function TestSheet() {
  const sheet = useSheet({ columns, data: rows, getRowId: (row) => row.id });
  return <Sheet instance={sheet} />;
}

// jsdom has no Popover API, so these stand in for the browser's side of it:
// it reports opening and closing with a toggle event.
function toggle(element: Element, newState: 'open' | 'closed') {
  act(() => {
    element.dispatchEvent(Object.assign(new Event('toggle'), { newState }));
  });
}

beforeAll(() => {
  HTMLElement.prototype.hidePopover = function () {
    toggle(this, 'closed');
  };
});

/** Clicks a header's filter button, as far as jsdom can: opens its panel. */
function openFilter(name: string) {
  const button = screen.getByRole('button', { name });
  const panel = document.getElementById(
    button.getAttribute('popovertarget') ?? '',
  );
  if (!panel) throw new Error(`No panel for ${name}`);
  toggle(panel, 'open');
  return panel;
}

const bodyRows = () => screen.getAllByRole('row').slice(1);

describe('SheetColumnFilter', () => {
  it('gives a filter button only to the columns that opt in', () => {
    render(<TestSheet />);

    expect(screen.getByRole('button', { name: 'Filter Name' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Filter Category' }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Filter Number' })).toBeNull();
  });

  it('filters by the text typed, ignoring case', () => {
    render(<TestSheet />);
    openFilter('Filter Name');

    const input = screen.getByRole('textbox', { name: 'Name contains' });
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: 'ALPHA' } });

    expect(bodyRows()).toHaveLength(1);
    expect(screen.getByText('(filtered)')).toBeTruthy();
  });

  it('closes on Enter, and on Escape without passing it on', () => {
    render(<TestSheet />);
    openFilter('Filter Name');
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
    expect(screen.queryByRole('textbox')).toBeNull();

    openFilter('Filter Name');
    const handled = !fireEvent.keyDown(screen.getByRole('textbox'), {
      key: 'Escape',
    });

    expect(handled).toBe(true);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('picks values from a checklist with their counts', () => {
    render(<TestSheet />);
    openFilter('Filter Category');

    const a = screen.getByRole('checkbox', { name: 'A 2' });
    expect(document.activeElement).toBe(a);
    fireEvent.click(a);

    expect(bodyRows()).toHaveLength(2);
    fireEvent.click(screen.getByRole('checkbox', { name: 'B 1' }));
    expect(bodyRows()).toHaveLength(3);
  });

  it('keeps a picked value listed when other filters hide its rows', () => {
    render(<TestSheet />);
    openFilter('Filter Category');
    fireEvent.click(screen.getByRole('checkbox', { name: 'A 2' }));
    openFilter('Filter Name');
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'beta' },
    });
    openFilter('Filter Category');

    expect(
      screen.getByRole('checkbox', { name: 'A 0' }).matches(':checked'),
    ).toBe(true);
    expect(screen.getByRole('checkbox', { name: 'B 1' })).toBeTruthy();
  });

  it('shows the latest server counts while the values filter is open', () => {
    type Facets = Record<string, Map<string, number>>;
    const facetedUniqueValues: NonNullable<
      UseSheetOptions<Row>['facetedUniqueValues']
    > = (table, columnId) => () => {
      const { facets } = table.options.meta as { facets: Facets };
      return facets[columnId] ?? new Map();
    };
    function ServerFilteredSheet({ facets }: { facets: Facets }) {
      const sheet = useSheet({
        columns,
        data: rows,
        manualFiltering: true,
        meta: { facets },
        facetedUniqueValues,
      });
      return <Sheet instance={sheet} />;
    }

    const { rerender } = render(
      <ServerFilteredSheet facets={{ category: new Map([['A', 30]]) }} />,
    );
    openFilter('Filter Category');
    expect(screen.getByRole('checkbox', { name: 'A 30' })).toBeTruthy();

    // C isn't in the loaded rows: only the server knows it.
    rerender(
      <ServerFilteredSheet facets={{ category: new Map([['C', 12]]) }} />,
    );
    expect(screen.getByRole('checkbox', { name: 'C 12' })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'A 30' })).toBeNull();
  });

  it('clears its column and closes', () => {
    render(<TestSheet />);
    openFilter('Filter Category');
    fireEvent.click(screen.getByRole('checkbox', { name: 'A 2' }));

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));

    expect(bodyRows()).toHaveLength(3);
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});
