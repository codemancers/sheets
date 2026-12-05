import { fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createColumnHelper } from '@tanstack/react-table';
import { useSheet, type SheetFeatures } from '../hooks/use-sheet.js';
import { Sheet, type SheetProps } from './sheet.js';

type Row = { id: string; name: string };
const columnHelper = createColumnHelper<SheetFeatures, Row>();
const columns = columnHelper.columns([
  columnHelper.accessor('name', { header: 'Name' }),
]);
const rowsFrom = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: String(i),
    name: `Row ${i}`,
  }));

function EndReachedSheet({
  rows,
  ...props
}: Omit<SheetProps<Row>, 'instance'> & { rows: Row[] }) {
  const sheet = useSheet({ columns, data: rows, getRowId: (row) => row.id });
  return <Sheet instance={sheet} {...props} />;
}

// jsdom does no layout, so the sheet's sizes are set here: a sheet
// `size.client` pixels tall whose rows take `size.content` pixels.
const size = { client: 300, content: 1000 };
const scrollTops = new WeakMap<Element, number>();
const isSheet = (element: Element) => element.getAttribute('role') === 'table';

beforeEach(() => {
  size.client = 300;
  size.content = 1000;
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(
    function (this: Element) {
      return isSheet(this) ? size.client : 0;
    },
  );
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(
    function (this: Element) {
      return isSheet(this) ? size.content : 0;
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
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Scrolls the sheet to `top`, as a person would. */
function scrollTo(top: number) {
  const sheet = screen.getByRole('table');
  scrollTops.set(sheet, top);
  fireEvent.scroll(sheet);
}

describe('reaching the end', () => {
  it('calls onEndReached once when the sheet is scrolled near its end', () => {
    const onEndReached = vi.fn();
    render(<EndReachedSheet rows={rowsFrom(20)} onEndReached={onEndReached} />);
    // 700px from the end.
    expect(onEndReached).not.toHaveBeenCalled();

    // 400px from the end, then again before the app has re-rendered.
    scrollTo(300);
    scrollTo(310);

    expect(onEndReached).toHaveBeenCalledTimes(1);
  });

  it('calls again after the sheet is scrolled away from the end and back', () => {
    const onEndReached = vi.fn();
    render(<EndReachedSheet rows={rowsFrom(20)} onEndReached={onEndReached} />);
    scrollTo(300);

    scrollTo(0);
    scrollTo(300);

    expect(onEndReached).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['while more rows load', { isLoadingMore: true }],
    ['while the first rows load', { isLoading: true }],
  ])("doesn't call %s", (_, state) => {
    const onEndReached = vi.fn();
    render(
      <EndReachedSheet
        rows={rowsFrom(20)}
        onEndReached={onEndReached}
        {...state}
      />,
    );

    scrollTo(700);

    expect(onEndReached).not.toHaveBeenCalled();
  });

  it("doesn't call before the sheet is laid out", () => {
    size.client = 0;
    const onEndReached = vi.fn();
    render(<EndReachedSheet rows={rowsFrom(20)} onEndReached={onEndReached} />);

    scrollTo(700);

    expect(onEndReached).not.toHaveBeenCalled();
  });

  // Rows that don't fill the sheet can't be scrolled, so nothing else would
  // reach the end again.
  it('calls again when new rows still leave it near the end', () => {
    size.content = 300;
    const onEndReached = vi.fn();
    const { rerender } = render(
      <EndReachedSheet rows={rowsFrom(5)} onEndReached={onEndReached} />,
    );
    expect(onEndReached).toHaveBeenCalledTimes(1);

    rerender(
      <EndReachedSheet
        rows={rowsFrom(5)}
        isLoadingMore
        onEndReached={onEndReached}
      />,
    );
    rerender(
      <EndReachedSheet rows={rowsFrom(10)} onEndReached={onEndReached} />,
    );

    expect(onEndReached).toHaveBeenCalledTimes(2);
  });

  // As the README does: no handler while a fetch runs, so a call can't be
  // lost to one.
  it('calls when a handler is passed while it is near the end', () => {
    size.content = 300;
    const onEndReached = vi.fn();
    const rows = rowsFrom(5);
    const { rerender } = render(<EndReachedSheet rows={rows} />);

    rerender(<EndReachedSheet rows={rows} onEndReached={onEndReached} />);

    expect(onEndReached).toHaveBeenCalledTimes(1);
  });

  // A page that fails leaves the same rows. Calling again straight away would
  // fetch it again, and again.
  it("doesn't call again when loading ends with the same rows", () => {
    size.content = 300;
    const onEndReached = vi.fn();
    const rows = rowsFrom(5);
    // As the README does: a new function on every render, and none while a
    // fetch runs.
    const { rerender } = render(
      <EndReachedSheet rows={rows} onEndReached={() => onEndReached()} />,
    );
    rerender(<EndReachedSheet rows={rows} isLoadingMore />);
    rerender(
      <EndReachedSheet rows={rows} onEndReached={() => onEndReached()} />,
    );

    scrollTo(0);

    expect(onEndReached).toHaveBeenCalledTimes(1);
  });

  it('shows two placeholder rows while more rows load', () => {
    render(<EndReachedSheet rows={rowsFrom(3)} isLoadingMore />);

    // Every row stays, and the placeholders are hidden from assistive tech.
    expect(screen.getAllByRole('row')).toHaveLength(4);
    const [, body] = screen.getAllByRole('rowgroup');
    const placeholders = body.querySelector(':scope > [aria-hidden="true"]');
    expect(placeholders?.children).toHaveLength(2);
  });

  it('passes its ref to the element that scrolls', () => {
    const ref = createRef<HTMLDivElement>();
    render(<EndReachedSheet rows={rowsFrom(3)} ref={ref} />);

    expect(ref.current).toBe(screen.getByRole('table'));
  });
});
