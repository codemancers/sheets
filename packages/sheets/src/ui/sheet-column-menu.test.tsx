import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import { createColumnHelper } from '@tanstack/react-table';
import { textFilter } from '../hooks/filters.js';
import { useSheet, type SheetFeatures } from '../hooks/use-sheet.js';
import { Sheet } from './sheet.js';
import { SheetColumnsMenu } from './sheet-columns-menu.js';
import { SheetEditableTextCell } from './cells/editable-text-cell.js';

type Row = { id: string; a: string; b: string; c: string };
const columnHelper = createColumnHelper<SheetFeatures, Row>();
const columns = columnHelper.columns([
  columnHelper.accessor('a', { header: 'A', size: 100 }),
  columnHelper.accessor('b', { header: 'B', size: 200, filterFn: textFilter }),
  columnHelper.accessor('c', { header: 'C', size: 150, enableHiding: false }),
]);
const data = [{ id: '1', a: 'a1', b: 'b1', c: 'c1' }];

function TestSheet({
  enableColumnPinning = true,
  enableColumnHiding = true,
}: {
  enableColumnPinning?: boolean;
  enableColumnHiding?: boolean;
}) {
  const sheet = useSheet({ columns, data, getRowId: (row) => row.id });
  return (
    <Sheet
      instance={sheet}
      enableColumnOrdering
      enableColumnPinning={enableColumnPinning}
      enableColumnHiding={enableColumnHiding}
    />
  );
}

/** The columns menu in an app's own toolbar, with no menus in the headers. */
function ToolbarSheet() {
  const sheet = useSheet({ columns, data, getRowId: (row) => row.id });
  return (
    <>
      <SheetColumnsMenu instance={sheet} labels={{ columns: 'Fields' }} />
      <Sheet instance={sheet} />
    </>
  );
}

// jsdom has no Popover API: these stand in for the browser's toggle events.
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

function openMenu(name: string) {
  const button = screen.getByRole('button', { name });
  const panel = document.getElementById(
    button.getAttribute('popovertarget') ?? '',
  );
  if (!panel) throw new Error(`No menu for ${name}`);
  toggle(panel, 'open');
  return button;
}

// Without the corner, which also holds the open columns menu.
const headers = () =>
  screen
    .getAllByRole('columnheader')
    .slice(1)
    .map((header) => header.textContent);
const cells = () => screen.getAllByRole('cell').map((cell) => cell.textContent);

describe('column menu', () => {
  it('shows no menu unless asked', () => {
    render(
      <TestSheet enableColumnPinning={false} enableColumnHiding={false} />,
    );
    expect(screen.queryByRole('button', { name: 'A options' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Columns' })).toBeNull();
  });

  it('opens the menu on right-click, where the header has one', () => {
    render(<TestSheet enableColumnPinning={false} />);
    const header = (name: string) =>
      screen.getByRole('columnheader', { name: new RegExp(`^${name}`) });
    // Not cancelled: the browser shows its own menu.
    expect(fireEvent.contextMenu(header('C'))).toBe(true);

    const button = screen.getByRole('button', { name: 'A options' });
    let clicked = false;
    button.addEventListener('click', () => (clicked = true));
    expect(fireEvent.contextMenu(header('A'))).toBe(false);
    expect(clicked).toBe(true);
  });

  it("leaves right-click alone in a header's own popover", () => {
    render(<TestSheet />);
    openMenu('Filter B');
    // The browser's menu, to paste into the filter.
    expect(
      fireEvent.contextMenu(
        screen.getByRole('textbox', { name: 'B contains' }),
      ),
    ).toBe(true);
  });

  it('opens nothing when the pointer of a right-click is cancelled', () => {
    render(<TestSheet />);
    const button = screen.getByRole('button', { name: 'A options' });
    let clicked = 0;
    button.addEventListener('click', () => clicked++);
    const header = screen.getByRole('columnheader', { name: /^A/ });
    // Fired with the button still down, as on macOS and Linux: the menu
    // opens on release.
    fireEvent.contextMenu(header, { buttons: 2 });
    expect(clicked).toBe(0);
    fireEvent.pointerUp(window);
    expect(clicked).toBe(1);

    fireEvent.contextMenu(header, { buttons: 2 });
    fireEvent.pointerCancel(window);
    fireEvent.pointerUp(window);
    expect(clicked).toBe(1);
  });

  it('offers only what the column allows', () => {
    render(<TestSheet enableColumnPinning={false} />);
    openMenu('A options');
    expect(screen.getByRole('button', { name: 'Hide column' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Pin column' })).toBeNull();
    // C can't be hidden, and pinning is off, so it has no menu.
    expect(screen.queryByRole('button', { name: 'C options' })).toBeNull();
  });

  it('pins a column first, without a move handle, and unpins it', () => {
    render(<TestSheet />);
    openMenu('B options');
    fireEvent.click(screen.getByRole('button', { name: 'Pin column' }));
    expect(headers()).toEqual(['B', 'A', 'C']);
    expect(cells()).toEqual(['b1', 'a1', 'c1']);
    expect(screen.queryByRole('button', { name: 'Move B' })).toBeNull();
    // The tracks follow the pinned order too, and B stays after the row
    // numbers while the sheet scrolls.
    const style = screen.getByRole('table').style;
    expect(style.getPropertyValue('--sheet-columns')).toBe(
      '40px 200px 100px 150px 1fr',
    );
    expect(style.getPropertyValue('--sheet-pin-0')).toBe('40px');
    expect(screen.getAllByRole('cell')[0].style.position).toBe('sticky');

    openMenu('B options');
    fireEvent.click(screen.getByRole('button', { name: 'Unpin column' }));
    expect(headers()).toEqual(['A', 'B', 'C']);
    expect(screen.getByRole('button', { name: 'Move B' })).toBeTruthy();
  });

  it('hides a column, and the columns menu in the corner shows it again', () => {
    render(<TestSheet />);
    openMenu('A options');
    fireEvent.click(screen.getByRole('button', { name: 'Hide column' }));
    expect(headers()).toEqual(['B', 'C']);

    openMenu('Columns');
    const a = screen.getByRole('checkbox', { name: 'A' });
    expect(a).toHaveProperty('checked', false);
    expect(screen.getByRole('checkbox', { name: 'C' })).toHaveProperty(
      'disabled',
      true,
    );
    fireEvent.click(a);
    expect(headers()).toEqual(['A', 'B', 'C']);
  });

  it("shows and hides columns from an app's own toolbar", () => {
    render(<ToolbarSheet />);
    openMenu('Fields');
    fireEvent.click(screen.getByRole('checkbox', { name: 'B' }));
    expect(headers()).toEqual(['A', 'C']);
  });
});

// A header that renders markup, such as a name and a button, isn't a name
// the sheet can use in its menus or for assistive tech.
describe('column names', () => {
  type Person = { id: string; first_name: string; last_name: string };
  const person = createColumnHelper<SheetFeatures, Person>();
  const peopleColumns = (meta?: { label: string }) =>
    person.columns([
      person.accessor('first_name', {
        header: () => (
          <span>
            First name{' '}
            <button type="button" aria-label="Field settings">
              ⚙
            </button>
          </span>
        ),
        filterFn: textFilter,
        meta,
        cell: ({ getValue }) => <SheetEditableTextCell value={getValue()} />,
      }),
      person.accessor('last_name', { header: 'Last name' }),
    ]);
  const people = [{ id: '1', first_name: 'Ada', last_name: 'Lovelace' }];

  function PeopleSheet({ meta }: { meta?: { label: string } }) {
    const sheet = useSheet({
      columns: peopleColumns(meta),
      data: people,
      getRowId: (row) => row.id,
    });
    return <Sheet instance={sheet} enableColumnOrdering enableColumnHiding />;
  }

  it("names a column by its meta.label when its header isn't text", () => {
    render(<PeopleSheet meta={{ label: 'First name' }} />);

    for (const name of [
      'Sort First name',
      'Filter First name',
      'Move First name',
      'First name options',
    ])
      expect(screen.getByRole('button', { name })).toBeTruthy();
    expect(
      screen.getByRole('separator', { name: 'Resize First name' }),
    ).toBeTruthy();
    openMenu('Columns');
    expect(screen.getByRole('checkbox', { name: 'First name' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ada' }));
    expect(screen.getByRole('textbox', { name: 'First name' })).toBeTruthy();
  });

  it('falls back to the column id with neither', () => {
    render(<PeopleSheet />);

    expect(
      screen.getByRole('button', { name: 'Sort first_name' }),
    ).toBeTruthy();
  });
});
