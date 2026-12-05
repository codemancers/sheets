import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createColumnHelper } from '@tanstack/react-table';
import { useSheet, type SheetFeatures } from '../hooks/use-sheet.js';
import { Sheet, type SheetProps } from '../ui/sheet.js';
import { VirtualSheet } from './virtual-sheet.js';

type Row = { id: string; name: string };
const columnHelper = createColumnHelper<SheetFeatures, Row>();
const columns = columnHelper.columns([
  columnHelper.accessor('name', { header: 'Name' }),
  columnHelper.display({
    id: 'open',
    header: 'Open',
    cell: ({ row }) => <button type="button">Open {row.original.name}</button>,
  }),
]);
const rowsFrom = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: String(i),
    name: `Row ${i}`,
  }));

function TestSheet({
  rows,
  windowed = true,
  ...props
}: Omit<SheetProps<Row>, 'instance'> & { rows: Row[]; windowed?: boolean }) {
  const sheet = useSheet({ columns, data: rows, getRowId: (row) => row.id });
  const Component = windowed ? VirtualSheet : Sheet;
  return <Component instance={sheet} rowHeight={ROW} {...props} />;
}

// jsdom does no layout, so the sizes TanStack Virtual reads are set here: a
// sheet 300px tall, whose rows are 30px each, and the scroll position. Older
// versions read the sheet's offsetHeight, newer ones its clientHeight.
const ROW = 30;
const VIEW = 300;
const scrollTops = new WeakMap<Element, number>();
const isSheet = (element: Element) => element.getAttribute('role') === 'table';
const scrollIntoView = vi.fn();

beforeEach(() => {
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(
    function (this: Element) {
      return isSheet(this) ? VIEW : 0;
    },
  );
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(
    function (this: Element) {
      return isSheet(this)
        ? this.querySelectorAll('[data-index]').length && totalHeight(this)
        : 0;
    },
  );
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      if (isSheet(this)) return VIEW;
      return this.hasAttribute('data-index') ? ROW : 0;
    },
  );
  vi.spyOn(Element.prototype, 'scrollTop', 'get').mockImplementation(function (
    this: Element,
  ) {
    return scrollTops.get(this) ?? 0;
  });
  vi.spyOn(Element.prototype, 'scrollTop', 'set').mockImplementation(function (
    this: Element,
    value: number,
  ) {
    scrollTops.set(this, value);
  });
  // jsdom has neither; TanStack Virtual scrolls with scrollTo.
  Element.prototype.scrollTo = function (this: Element, options) {
    scrollTops.set(this, (options as ScrollToOptions).top ?? 0);
    fireEvent.scroll(this);
  } as Element['scrollTo'];
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  vi.restoreAllMocks();
  scrollIntoView.mockClear();
  delete (Element.prototype as Partial<Element>).scrollTo;
  delete (Element.prototype as Partial<Element>).scrollIntoView;
});

/** The height of the rows, from the windowed body's own height. */
function totalHeight(sheet: Element) {
  const body = sheet.querySelector('[data-index]')?.parentElement;
  return body ? parseFloat(body.style.height) : 0;
}

/** Scrolls the sheet to `top`, as a person would. */
function scrollTo(top: number) {
  const sheet = screen.getByRole('table');
  scrollTops.set(sheet, top);
  fireEvent.scroll(sheet);
}

const drawn = (name: string) => screen.queryByText(name) !== null;
const bodyRows = () =>
  screen
    .getAllByRole('row')
    .filter((row) => row.closest('[data-index]') !== null);

describe('VirtualSheet', () => {
  it('draws only the rows on screen', () => {
    render(<TestSheet rows={rowsFrom(1000)} />);

    expect(drawn('Row 0')).toBe(true);
    expect(drawn('Row 999')).toBe(false);
    // Ten fit in 300px, and five more are drawn ahead.
    expect(bodyRows()).toHaveLength(15);
  });

  it('draws the rows further down as it scrolls', () => {
    render(<TestSheet rows={rowsFrom(1000)} />);

    scrollTo(500 * ROW);

    expect(drawn('Row 500')).toBe(true);
    expect(drawn('Row 0')).toBe(false);
  });

  it('tells assistive tech where each row is in the whole table', () => {
    render(<TestSheet rows={rowsFrom(1000)} onAddRow={vi.fn()} />);
    scrollTo(500 * ROW);

    // The header row, 1,000 rows, and the add row.
    expect(screen.getByRole('table').getAttribute('aria-rowcount')).toBe(
      '1002',
    );
    const [header] = screen.getAllByRole('row');
    expect(header.getAttribute('aria-rowindex')).toBe('1');
    const row500 = screen.getByText('Row 500').closest('[role="row"]');
    expect(row500?.getAttribute('aria-rowindex')).toBe('502');
    const addRow = screen.getByRole('button', { name: 'Add row' });
    expect(addRow.closest('[role="row"]')?.getAttribute('aria-rowindex')).toBe(
      '1002',
    );
  });

  it.each([
    ['onEndReached is passed', { onEndReached: vi.fn() }],
    ['more rows are loading', { isLoadingMore: true }],
  ])('says the row count is unknown while %s', (_, state) => {
    render(<TestSheet rows={rowsFrom(1000)} {...state} />);

    expect(screen.getByRole('table').getAttribute('aria-rowcount')).toBe('-1');
  });

  it('leaves the plain Sheet as it was', () => {
    render(<TestSheet rows={rowsFrom(3)} windowed={false} />);

    expect(screen.getByRole('table').hasAttribute('aria-rowcount')).toBe(false);
    for (const row of screen.getAllByRole('row'))
      expect(row.hasAttribute('aria-rowindex')).toBe(false);
  });

  it('keeps a row with focus drawn when it scrolls far away', () => {
    render(<TestSheet rows={rowsFrom(1000)} />);
    const button = screen.getByRole('button', { name: 'Open Row 2' });
    act(() => button.focus());

    scrollTo(500 * ROW);

    expect(drawn('Row 500')).toBe(true);
    expect(button.isConnected).toBe(true);
    expect(document.activeElement).toBe(button);
  });

  it('calls onEndReached near the end', () => {
    const onEndReached = vi.fn();
    render(<TestSheet rows={rowsFrom(1000)} onEndReached={onEndReached} />);

    scrollTo(1000 * ROW - VIEW - 100);

    expect(onEndReached).toHaveBeenCalledTimes(1);
  });

  // A new search, say, while far down the old one: the browser pulls the
  // scroll position back within the new rows.
  it('draws the new rows when fewer replace them far down', () => {
    const { rerender } = render(<TestSheet rows={rowsFrom(1000)} />);
    scrollTo(500 * ROW);

    rerender(<TestSheet rows={rowsFrom(50)} />);
    scrollTo(50 * ROW - VIEW);

    expect(drawn('Row 49')).toBe(true);
    expect(drawn('Row 500')).toBe(false);
  });

  it('passes its ref to the element that scrolls', () => {
    const ref = createRef<HTMLDivElement>();
    render(<TestSheet rows={rowsFrom(3)} ref={ref} />);

    expect(ref.current).toBe(screen.getByRole('table'));
  });

  describe('a highlighted row', () => {
    // TanStack Virtual settles a scroll over a few frames.
    it('is scrolled to', async () => {
      render(<TestSheet rows={rowsFrom(1000)} highlightedRowId="500" />);

      await waitFor(() => expect(drawn('Row 500')).toBe(true));
      // The windowed sheet scrolls, not the row itself.
      expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it('is scrolled to when it arrives after being highlighted', async () => {
      const { rerender } = render(
        <TestSheet rows={rowsFrom(1000)} highlightedRowId="1500" />,
      );
      expect(drawn('Row 1500')).toBe(false);

      rerender(<TestSheet rows={rowsFrom(2000)} highlightedRowId="1500" />);

      await waitFor(() => expect(drawn('Row 1500')).toBe(true));
    });

    // In a window a row mounts again each time it scrolls back in, and a row
    // that scrolled itself into view would pull the sheet back to it.
    it("doesn't pull the sheet back once it's been scrolled away from", async () => {
      const { rerender } = render(
        <TestSheet rows={rowsFrom(1000)} highlightedRowId="500" />,
      );
      await waitFor(() => expect(drawn('Row 500')).toBe(true));

      scrollTo(0);
      scrollTo(495 * ROW);
      rerender(<TestSheet rows={rowsFrom(1000)} highlightedRowId="500" />);
      await act(() => new Promise((resolve) => setTimeout(resolve, 200)));

      expect(screen.getByRole('table').scrollTop).toBe(495 * ROW);
      expect(scrollIntoView).not.toHaveBeenCalled();
    });
  });
});
