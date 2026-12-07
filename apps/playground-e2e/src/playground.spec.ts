import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

const demo = (page: Page, name: string) => page.getByRole('region', { name });
const dataRow = (page: Page, region: string, index: number) =>
  demo(page, region)
    .getByRole('row')
    .nth(index + 1);

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('loads the playground', async ({ page }) => {
  await expect(page).toHaveTitle('Sheets playground');
  await expect(
    page.getByRole('heading', { name: 'Sheets playground' }),
  ).toBeVisible();
});

test.describe('sorting and row actions', () => {
  const region = 'Sorting and row actions';

  test('sorts by title, then reverses', async ({ page }) => {
    const firstTitle = dataRow(page, region, 0).getByRole('link').first();
    await expect(firstTitle).toHaveText('Draft the launch post');

    const sort = demo(page, region).getByRole('button', { name: 'Sort Title' });
    await sort.click();
    await expect(firstTitle).toHaveText('Accessibility pass');
    await sort.click();
    await expect(firstTitle).toHaveText('Write release notes');
  });

  test('opens a row in a drawer and returns focus when it closes', async ({
    page,
  }) => {
    const row = dataRow(page, region, 1);
    const open = row.getByRole('button', { name: 'Open', exact: true });

    await open.click();
    const drawer = page.getByRole('dialog', {
      name: 'Set up the staging server',
    });
    await expect(drawer).toBeVisible();
    await expect(row).toHaveAttribute('aria-current', 'true');

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(open).toBeFocused();
  });

  test('opens a row from its name', async ({ page }) => {
    await dataRow(page, region, 0)
      .getByRole('link', { name: 'Draft the launch post' })
      .click();
    await expect(
      page.getByRole('dialog', { name: 'Draft the launch post' }),
    ).toBeVisible();
  });

  test('resizes a column by dragging its edge', async ({ page }) => {
    const header = demo(page, region).getByRole('columnheader', {
      name: /Title/,
    });
    const handle = demo(page, region).getByRole('separator', {
      name: 'Resize Title',
    });
    const cell = dataRow(page, region, 0).getByRole('cell').first();
    const before = await header.boundingBox();
    const box = await handle.boundingBox();
    const x = (box?.x ?? 0) + (box?.width ?? 0) / 2;
    const y = (box?.y ?? 0) + (box?.height ?? 0) / 2;

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 5 });
    await page.mouse.up();

    await expect(handle).toHaveAttribute('aria-valuenow', '360');
    // The header and the rows follow the new width.
    const width = (before?.width ?? 0) + 60;
    expect((await header.boundingBox())?.width).toBeCloseTo(width, 0);
    expect((await cell.boundingBox())?.width).toBeCloseTo(width, 0);
  });
});

test.describe('inline editing', () => {
  const region = 'Inline editing';

  test('stages a title, then saves the row', async ({ page }) => {
    const row = dataRow(page, region, 0);
    await row.getByRole('button', { name: 'Draft the launch post' }).click();
    await row.getByRole('textbox').fill('Draft the launch blog post');
    await row.getByRole('textbox').press('Enter');

    await expect(row.getByRole('status')).toHaveText('Unsaved');
    await expect(row.getByRole('status')).toHaveText('Saved');
    await expect(
      row.getByRole('button', { name: 'Draft the launch blog post' }),
    ).toBeVisible();
  });

  test('keeps a refused title on its cell with the reason', async ({
    page,
  }) => {
    const row = dataRow(page, region, 1);
    await row
      .getByRole('button', { name: 'Set up the staging server' })
      .click();
    await row.getByRole('textbox').fill('taken');
    await row.getByRole('textbox').press('Enter');

    await expect(row.getByRole('alert')).toHaveText('That name is taken');
    await expect(
      row.getByRole('button', { name: 'taken', exact: true }),
    ).toBeVisible();
  });

  test('rejects an empty title before saving', async ({ page }) => {
    const row = dataRow(page, region, 2);
    await row.getByRole('button', { name: 'Accessibility pass' }).click();
    await row.getByRole('textbox').fill('');
    await row.getByRole('textbox').press('Enter');

    await expect(row.getByRole('alert')).toHaveText('Title is required');
  });

  test('Escape abandons the edit', async ({ page }) => {
    const row = dataRow(page, region, 3);
    await row.getByRole('button', { name: 'Publish v0.1.0' }).click();
    await row.getByRole('textbox').fill('Something else');
    await row.getByRole('textbox').press('Escape');

    await expect(
      row.getByRole('button', { name: 'Publish v0.1.0' }),
    ).toBeVisible();
    await expect(row.getByRole('status')).toHaveCount(0);
  });

  test("batches a row's edits into one save", async ({ page }) => {
    const row = dataRow(page, region, 4);
    await row.getByRole('button', { name: 'Alan' }).click();
    await row.getByRole('textbox').fill('Margaret');
    await row.getByRole('textbox').press('Enter');
    await row.getByRole('button', { name: 'Review the README' }).click();
    await row.getByRole('textbox').fill('Review the docs');
    await row.getByRole('textbox').press('Enter');

    await expect(row.getByRole('status')).toHaveText(['Saved', 'Saved']);
  });

  test('reports a network failure on the cell it sent', async ({ page }) => {
    const row = dataRow(page, region, 0);
    const owner = row.getByRole('cell').nth(1);
    await owner.getByRole('button').click();
    await owner.getByRole('textbox').fill('offline');
    await owner.getByRole('textbox').press('Enter');

    await expect(owner.getByRole('alert')).toHaveText(
      'Could not save. Check your connection.',
    );
  });
});

test.describe('keyboard', () => {
  test('sorts from a focused header button', async ({ page }) => {
    const region = demo(page, 'Sorting and row actions');
    const sort = region.getByRole('button', { name: 'Sort Title' });

    await sort.focus();
    await expect(sort).toHaveCSS('opacity', '1');
    await page.keyboard.press('Enter');

    await expect(
      region.getByRole('columnheader', { name: /Title/ }),
    ).toHaveAttribute('aria-sort', 'ascending');
  });

  test('resizes a column with the arrow keys', async ({ page }) => {
    const region = demo(page, 'Sorting and row actions');
    const handle = region.getByRole('separator', { name: 'Resize Title' });

    await handle.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');

    await expect(handle).toHaveAttribute('aria-valuenow', '360');
  });

  test('Enter returns focus to the cell', async ({ page }) => {
    const row = dataRow(page, 'Inline editing', 2);
    await row.getByRole('button', { name: 'Accessibility pass' }).click();
    await expect(row.getByRole('textbox', { name: 'Title' })).toBeFocused();

    await page.keyboard.press('Enter');

    await expect(
      row.getByRole('button', { name: 'Accessibility pass' }),
    ).toBeFocused();
  });

  test('Tab moves on to the next cell', async ({ page }) => {
    const row = dataRow(page, 'Inline editing', 2);
    await row.getByRole('button', { name: 'Accessibility pass' }).click();

    await page.keyboard.press('Tab');

    await expect(row.getByRole('button', { name: 'Grace' })).toBeFocused();
  });

  // Data entry: type into a cell, Tab, type into the next, as in a spreadsheet.
  test('types straight into a cell, then Tab and the next', async ({
    page,
  }) => {
    const row = dataRow(page, 'Inline editing', 2);
    await row.getByRole('button', { name: 'Accessibility pass' }).focus();

    await page.keyboard.type('Audit the docs');
    await expect(row.getByRole('textbox')).toHaveValue('Audit the docs');
    await page.keyboard.press('Tab');
    await expect(row.getByRole('button', { name: 'Grace' })).toBeFocused();
    await page.keyboard.type('Linus');
    await expect(row.getByRole('textbox')).toHaveValue('Linus');
    await page.keyboard.press('Tab');

    await expect(row.getByRole('status')).toHaveText(['Saved', 'Saved']);
    await expect(row).toContainText('Audit the docs');
  });
});

test.describe('full screen', () => {
  test('fills the window, and Escape returns', async ({ page }) => {
    const region = demo(page, 'Inline editing');
    const expand = region.getByRole('button', { name: 'Full screen' });
    const exit = region.getByRole('button', { name: 'Exit full screen' });

    await expand.click();
    const box = await region.getByRole('table').boundingBox();
    const viewport = page.viewportSize();
    expect(box?.width).toBe(viewport?.width);
    expect(box?.height).toBeGreaterThan((viewport?.height ?? 0) - 60);
    await expect(page).toHaveURL(/full=editing/);

    // Escape in a cell editor cancels the edit and stays full screen.
    await dataRow(page, 'Inline editing', 0)
      .getByRole('button', { name: 'Draft the launch post' })
      .click();
    await page.keyboard.press('Escape');
    await expect(exit).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(exit).toBeHidden();
    await expect(expand).toBeFocused();
    await expect(page).not.toHaveURL(/full=/);
  });

  test('opens a demo straight from the URL', async ({ page }) => {
    await page.goto('/?full=large');
    const box = await demo(page, '1,000 rows').getByRole('table').boundingBox();
    expect(box?.width).toBe(page.viewportSize()?.width);
  });
});

test.describe('reordering columns', () => {
  const sorting = 'Sorting and row actions';
  const large = '1,000 rows';
  /** The header texts in one header row, without the row-number column. */
  const headers = async (page: Page, region: string, row = 0) =>
    (
      await demo(page, region)
        .getByRole('row')
        .nth(row)
        .getByRole('columnheader')
        .allTextContents()
    ).filter((text) => text && text !== 'Row');
  const handle = (page: Page, region: string, column: string) =>
    demo(page, region).getByRole('button', {
      name: `Move ${column}`,
      exact: true,
    });

  test('drags a column onto another header', async ({ page }) => {
    const target = demo(page, sorting).getByRole('columnheader', {
      name: /Status/,
    });
    const box = await target.boundingBox();
    // Onto the left half of Status: before it.
    await handle(page, sorting, 'Owner').dragTo(target, {
      targetPosition: { x: (box?.width ?? 0) / 4, y: (box?.height ?? 0) / 2 },
    });

    expect(await headers(page, sorting)).toEqual([
      'Title',
      'Owner',
      'Status',
      'Due',
    ]);
  });

  /** Drags a grip onto a header, `at` across it (0 is its left edge). */
  const drag = async (
    page: Page,
    from: Locator,
    to: Locator,
    at: number,
    escape = false,
  ) => {
    const [grip, box] = await Promise.all([
      from.boundingBox(),
      to.boundingBox(),
    ]);
    if (!grip || !box) throw new Error('Nothing to drag');
    const x = box.x + box.width * at;
    const y = box.y + box.height / 2;
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, y, { steps: 8 });
    if (escape) await page.keyboard.press('Escape');
    await page.mouse.move(x + 2, y, { steps: 2 });
    await page.mouse.up();
  };
  const header = (page: Page, region: string, name: RegExp) =>
    demo(page, region).getByRole('columnheader', { name });

  test('drags a column to the right, then refuses one from another sheet', async ({
    page,
  }) => {
    // Tall enough to show both sheets, so nothing scrolls mid-drag.
    await page.setViewportSize({ width: 1280, height: 2400 });
    // Onto the right half of Owner: after it. Status's own header moves.
    await drag(
      page,
      handle(page, sorting, 'Status'),
      header(page, sorting, /Owner/),
      0.75,
    );
    expect(await headers(page, sorting)).toEqual([
      'Title',
      'Owner',
      'Status',
      'Due',
    ]);

    await drag(
      page,
      handle(page, large, 'Owner'),
      header(page, sorting, /Due/),
      0.25,
    );
    expect(await headers(page, sorting)).toEqual([
      'Title',
      'Owner',
      'Status',
      'Due',
    ]);
    expect(await headers(page, large, 1)).toEqual([
      'Title',
      'Status',
      'Owner',
      'Due',
    ]);
  });

  test('Escape cancels a drag', async ({ page }) => {
    const owner = handle(page, sorting, 'Owner');
    const status = header(page, sorting, /Status/);

    await drag(page, owner, status, 0.25, true);
    expect(await headers(page, sorting)).toEqual([
      'Title',
      'Status',
      'Owner',
      'Due',
    ]);

    // The same steps without Escape do move it.
    await drag(page, owner, status, 0.25);
    expect(await headers(page, sorting)).toEqual([
      'Title',
      'Owner',
      'Status',
      'Due',
    ]);
  });

  test('drops by the half on screen, right to left', async ({ page }) => {
    await page.getByRole('button', { name: 'Right to left' }).click();
    // Right to left, the left half of Due is its end: after it.
    await drag(
      page,
      handle(page, sorting, 'Status'),
      header(page, sorting, /Due/),
      0.25,
    );

    expect(await headers(page, sorting)).toEqual([
      'Title',
      'Owner',
      'Due',
      'Status',
    ]);
  });

  test('moves a column from its menu, keeping focus', async ({ page }) => {
    const due = handle(page, sorting, 'Due');
    await due.focus();
    await page.keyboard.press('Enter');
    const menu = page.getByRole('dialog', { name: 'Move Due' });
    await expect(menu.getByRole('button', { name: 'Move left' })).toBeFocused();
    await expect(
      menu.getByRole('button', { name: 'Move right' }),
    ).toBeDisabled();

    await page.keyboard.press('Enter');

    await expect(menu).toBeHidden();
    await expect(due).toBeFocused();
    expect(await headers(page, sorting)).toEqual([
      'Title',
      'Status',
      'Due',
      'Owner',
    ]);
    await expect(demo(page, sorting).getByRole('status')).toHaveText(
      'Due moved to column 3 of 4',
    );
  });

  test('keeps a fixed column first', async ({ page }) => {
    await expect(handle(page, sorting, 'Title')).toHaveCount(0);
    await handle(page, sorting, 'Status').click();

    await expect(
      page
        .getByRole('dialog', { name: 'Move Status' })
        .getByRole('button', { name: 'Move left' }),
    ).toBeDisabled();
  });

  test('moves a column within its group', async ({ page }) => {
    await handle(page, large, 'Title').click();
    const menu = page.getByRole('dialog', { name: 'Move Title' });
    await expect(
      menu.getByRole('button', { name: 'Move left' }),
    ).toBeDisabled();
    await menu.getByRole('button', { name: 'Move right' }).click();

    expect(await headers(page, large, 0)).toEqual(['Task', 'Assignment']);
    expect(await headers(page, large, 1)).toEqual([
      'Status',
      'Title',
      'Owner',
      'Due',
    ]);
  });

  test('moves left and right on screen, right to left', async ({ page }) => {
    await page.getByRole('button', { name: 'Right to left' }).click();
    await handle(page, sorting, 'Status').click();
    // Right to left, Owner is to the left of Status.
    await page
      .getByRole('dialog', { name: 'Move Status' })
      .getByRole('button', { name: 'Move left' })
      .click();

    expect(await headers(page, sorting)).toEqual([
      'Title',
      'Owner',
      'Status',
      'Due',
    ]);
  });

  test.describe('on a touch screen', () => {
    test.use({ hasTouch: true, isMobile: true });

    test('shows the grip without a hover', async ({ page, browserName }) => {
      test.skip(browserName === 'firefox', 'Firefox has no mobile emulation');
      await expect(handle(page, sorting, 'Owner')).toHaveCSS('opacity', '1');
    });
  });

  // Widening a column slides its grip under the pointer, and Chrome then
  // started dragging the grip instead, which stopped the resize.
  test('resizes a movable column without moving it', async ({ page }) => {
    const separator = demo(page, sorting).getByRole('separator', {
      name: 'Resize Status',
    });
    const box = await separator.boundingBox();
    const x = (box?.x ?? 0) + (box?.width ?? 0) / 2;
    const y = (box?.y ?? 0) + (box?.height ?? 0) / 2;

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 6 });
    await page.mouse.up();

    await expect(separator).toHaveAttribute('aria-valuenow', '210');
    expect(await headers(page, sorting)).toEqual([
      'Title',
      'Status',
      'Owner',
      'Due',
    ]);
  });

  test('gives the handle a target of at least 24 pixels', async ({ page }) => {
    const header = demo(page, sorting).getByRole('columnheader', {
      name: /Owner/,
    });
    const [box, cell] = await Promise.all([
      handle(page, sorting, 'Owner').boundingBox(),
      header.boundingBox(),
    ]);

    expect(box?.width).toBeGreaterThanOrEqual(24);
    expect(box?.height).toBeGreaterThanOrEqual(24);
    expect(box && cell && box.x + box.width).toBeLessThanOrEqual(
      (cell?.x ?? 0) + (cell?.width ?? 0),
    );
  });
});

test.describe('hiding and pinning columns', () => {
  const region = 'Sorting and row actions';
  // Without the corner, which also holds the open columns menu.
  const headers = async (page: Page) =>
    (
      await demo(page, region).getByRole('columnheader').allTextContents()
    ).slice(1);
  const menuItem = async (page: Page, column: string, item: string) => {
    await demo(page, region)
      .getByRole('button', { name: `${column} options` })
      .click();
    await demo(page, region).getByRole('button', { name: item }).click();
  };
  /** Pins Due alone, narrow enough to leave room to scroll past it. */
  const pinDue = async (page: Page) => {
    await menuItem(page, 'Title', 'Unpin column');
    await menuItem(page, 'Due', 'Pin column');
    expect(await headers(page)).toEqual(['Due', 'Title', 'Status', 'Owner']);
  };
  /** The distance from the sheet's start edge to an element's. */
  const offset = async (page: Page, target: Locator, rtl = false) => {
    const [sheet, box] = await Promise.all([
      demo(page, region).getByRole('table').boundingBox(),
      target.boundingBox(),
    ]);
    if (!sheet || !box) throw new Error('Not on screen');
    return Math.round(
      rtl ? sheet.x + sheet.width - (box.x + box.width) : box.x - sheet.x,
    );
  };

  test('hides a column from its header and shows it from the corner', async ({
    page,
  }) => {
    await menuItem(page, 'Status', 'Hide column');
    expect(await headers(page)).toEqual(['Title', 'Owner', 'Due']);
    // Focus goes to the next column's menu, not lost with the header.
    await expect(
      demo(page, region).getByRole('button', { name: 'Owner options' }),
    ).toBeFocused();

    await demo(page, region).getByRole('button', { name: 'Columns' }).click();
    await page.getByRole('checkbox', { name: 'Status' }).check();
    expect(await headers(page)).toEqual(['Title', 'Status', 'Owner', 'Due']);
  });

  test('opens the column menu on right-click and from the keyboard', async ({
    page,
  }) => {
    await demo(page, region)
      .getByRole('columnheader', { name: /^Status/ })
      .click({ button: 'right' });
    // Still open once the mouse button is released, with focus on the first
    // item.
    const pin = demo(page, region).getByRole('button', { name: 'Pin column' });
    await expect(pin).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(pin).toBeHidden();
    await expect(
      demo(page, region).getByRole('button', { name: 'Status options' }),
    ).toBeFocused();

    // The context menu key, on a header's own control, sends the event with
    // no mouse button down. Playwright can't press that key itself.
    await demo(page, region)
      .getByRole('button', { name: 'Move Owner' })
      .dispatchEvent('contextmenu');
    await expect(pin).toBeFocused();
  });

  test('marks the end of the pinned columns with one line', async ({
    page,
  }) => {
    // The last pinned column's own border, darker, with no second line.
    const edge = await demo(page, region)
      .getByRole('columnheader', { name: /^Title/ })
      .evaluate((header) => {
        const view = header.ownerDocument.defaultView;
        return {
          width: view?.getComputedStyle(header).borderInlineEndWidth,
          extra: view?.getComputedStyle(header, '::after').content,
        };
      });
    expect(edge).toEqual({ width: '1px', extra: 'none' });
  });

  for (const rtl of [false, true]) {
    test(`keeps a pinned column in view as it scrolls${rtl ? ', right to left' : ''}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 420, height: 800 });
      if (rtl)
        await page.getByRole('button', { name: 'Right to left' }).click();
      await pinDue(page);
      const header = demo(page, region).getByRole('columnheader', {
        name: /^Due/,
      });
      const cell = dataRow(page, region, 0).getByRole('cell').first();
      expect(await offset(page, header, rtl)).toBe(40);

      // Further than the sheet is wide, past where rows as wide as the
      // sheet would carry the pinned cells away.
      const scrolled = await demo(page, region)
        .getByRole('table')
        .evaluate(
          (sheet, dir) => {
            sheet.scrollBy(dir * sheet.scrollWidth, 0);
            return Math.abs(sheet.scrollLeft) > sheet.clientWidth;
          },
          rtl ? -1 : 1,
        );
      expect(scrolled).toBe(true);
      expect(await offset(page, header, rtl)).toBe(40);
      expect(await offset(page, cell, rtl)).toBe(40);
    });
  }

  test('moves the next pinned column when one is resized', async ({ page }) => {
    await pinDue(page);
    await menuItem(page, 'Owner', 'Pin column');
    const owner = demo(page, region).getByRole('columnheader', {
      name: /^Owner/,
    });
    expect(await offset(page, owner)).toBe(40 + 120);

    await demo(page, region)
      .getByRole('separator', { name: 'Resize Due' })
      .focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => offset(page, owner)).toBe(40 + 130);
  });

  test('keeps focus on the menu button after pinning and unpinning', async ({
    page,
  }) => {
    const button = (column: string) =>
      demo(page, region).getByRole('button', { name: `${column} options` });
    await menuItem(page, 'Owner', 'Pin column');
    await expect(button('Owner')).toBeFocused();
    // Unpinning moves the header's element back into place.
    await menuItem(page, 'Owner', 'Unpin column');
    expect(await headers(page)).toEqual(['Title', 'Status', 'Owner', 'Due']);
    await expect(button('Owner')).toBeFocused();
  });

  test('scrolls focus clear of the pinned columns, but not for pinned cells', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 560, height: 800 });
    const sheet = demo(page, region).getByRole('table');
    const scrollToEnd = () =>
      sheet.evaluate((element) => {
        element.scrollLeft = element.scrollWidth;
        return element.scrollLeft;
      });
    const end = await scrollToEnd();
    expect(end).toBeGreaterThan(0);

    // A pinned title, focused and clicked, leaves the sheet where it is.
    const title = dataRow(page, region, 0).getByRole('link').first();
    await title.focus();
    expect(await sheet.evaluate((element) => element.scrollLeft)).toBe(end);
    // So does the columns button in the pinned corner.
    await demo(page, region).getByRole('button', { name: 'Columns' }).focus();
    expect(await sheet.evaluate((element) => element.scrollLeft)).toBe(end);

    // A control under the pinned columns scrolls out from under them.
    const move = demo(page, region).getByRole('button', {
      name: 'Move Status',
    });
    expect(await offset(page, move)).toBeLessThan(40 + 300);
    await move.focus();
    expect(await offset(page, move)).toBeGreaterThanOrEqual(40 + 300);
  });
});

test.describe('adding rows', () => {
  test('puts the add button right below the rows', async ({ page }) => {
    const region = demo(page, 'Adding rows');
    const rows = region.getByRole('row');
    // The last row is the add button's own; the one before it, the last task.
    const lastTask = await rows.nth((await rows.count()) - 2).boundingBox();
    const add = await region
      .getByRole('button', { name: 'Add task' })
      .boundingBox();

    if (!lastTask || !add) throw new Error('Nothing to measure');
    expect(
      Math.abs(add.y - (lastTask.y + lastTask.height)),
    ).toBeLessThanOrEqual(1);
  });

  test('creates a task from the new row', async ({ page }) => {
    const region = demo(page, 'Adding rows');
    // Header, three tasks and the add-row footer.
    await expect(region.getByRole('row')).toHaveCount(5);

    await region.getByRole('button', { name: 'Add task' }).click();
    const title = region.getByRole('textbox', { name: 'Title' });
    await expect(title).toBeFocused();
    await title.fill('Write the changelog');
    await title.press('Enter');

    await expect(
      region.getByRole('link', { name: 'Write the changelog' }),
    ).toBeVisible();
    await expect(region.getByRole('row')).toHaveCount(6);
  });

  test('discards an empty new row on Enter or clicking away', async ({
    page,
  }) => {
    const region = demo(page, 'Adding rows');
    const add = region.getByRole('button', { name: 'Add task' });

    await add.click();
    await region.getByRole('textbox', { name: 'Title' }).press('Enter');
    await expect(region.getByRole('row')).toHaveCount(5);

    await add.click();
    await region.getByRole('textbox', { name: 'Title' }).blur();
    await expect(region.getByRole('row')).toHaveCount(5);
  });

  test('shows why a create was refused, and retries it', async ({ page }) => {
    const region = demo(page, 'Adding rows');
    await region.getByRole('button', { name: 'Add task' }).click();
    const title = region.getByRole('textbox', { name: 'Title' });
    await title.fill('taken');
    await title.press('Enter');

    await expect(
      region.getByRole('button', { name: 'That name is taken' }),
    ).toBeVisible();
    // The typed title stays, so it's fixed rather than retyped.
    await region.getByRole('button', { name: 'taken', exact: true }).click();
    const retry = region.getByRole('textbox', { name: 'Title' });
    await expect(retry).toHaveValue('taken');
    await retry.fill('Plan the launch');
    await retry.press('Enter');

    await expect(
      region.getByRole('link', { name: 'Plan the launch' }),
    ).toBeVisible();
  });

  test('keeps the new row at the bottom while sorted', async ({ page }) => {
    const region = demo(page, 'Adding rows');
    await region.getByRole('button', { name: 'Sort Title' }).click();
    await region.getByRole('button', { name: 'Add task' }).click();

    // The footer hides while adding, so the new row is the last row.
    await expect(
      region.getByRole('row').last().getByRole('textbox', { name: 'Title' }),
    ).toBeVisible();
  });
});

test('shows loading and empty states', async ({ page }) => {
  const region = demo(page, 'Loading and empty states');
  await expect(region.locator('[aria-busy="true"]')).toBeVisible();
  await region.getByRole('button', { name: 'Empty', exact: true }).click();
  await expect(region.getByText('No tasks match this filter.')).toBeVisible();
  await region.getByRole('button', { name: 'Data', exact: true }).click();
  await expect(region.getByRole('row')).toHaveCount(5);
});

test('sorts 1,000 rows in the browser', async ({ page }) => {
  const region = demo(page, '1,000 rows');
  // Two header rows (the groups, then the columns) and the data rows.
  await expect(region.getByRole('row')).toHaveCount(1002);

  await region.getByRole('button', { name: 'Sort Title' }).click();

  await expect(
    region.getByRole('row').nth(2).getByRole('cell').first(),
  ).toHaveText('Accessibility pass');
});

test('loads the next rows near the end, until there are no more', async ({
  page,
}) => {
  const region = demo(page, 'Loading as you scroll');
  const sheet = region.getByRole('table');
  // The header row, then the rows loaded so far.
  await expect(region.getByRole('row')).toHaveCount(51);

  for (let loaded = 100; loaded <= 500; loaded += 50) {
    await sheet.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(region.getByRole('row')).toHaveCount(loaded + 1);
  }

  // All 500 are loaded: scrolling to the end asks for nothing more.
  await sheet.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await page.waitForTimeout(500);
  await expect(region.getByRole('row')).toHaveCount(501);
});

test.describe('windowing', () => {
  const region = '10,000 rows, windowed';
  const sheet = (page: Page) => demo(page, region).getByRole('table');
  const scrollTop = (page: Page) =>
    sheet(page).evaluate((element) => element.scrollTop);
  const scrollTo = (page: Page, top: number) =>
    sheet(page).evaluate((element, to) => {
      element.scrollTop = to;
    }, top);
  const scrollToEnd = (page: Page) =>
    sheet(page).evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });

  test('draws only the rows on screen', async ({ page }) => {
    await expect(dataRow(page, region, 0)).toContainText(
      'Draft the launch post',
    );
    // 2,500 rows are loaded, and only those in view are in the page.
    expect(await demo(page, region).getByRole('row').count()).toBeLessThan(40);
    // More may come, so the table doesn't know its row count yet.
    await expect(sheet(page)).toHaveAttribute('aria-rowcount', '-1');
  });

  test('loads the next rows near the end, until there are no more', async ({
    page,
  }) => {
    await expect(async () => {
      await scrollToEnd(page);
      // The header row and all 10,000 rows.
      await expect(sheet(page)).toHaveAttribute('aria-rowcount', '10001', {
        timeout: 1000,
      });
    }).toPass();

    await scrollToEnd(page);
    await expect(demo(page, region).getByRole('row').last()).toContainText(
      '#10000',
    );
  });

  test('scrolls back to the top through its ref', async ({ page }) => {
    await scrollTo(page, 20_000);
    await expect(dataRow(page, region, 0)).not.toContainText(
      'Draft the launch post',
    );

    await demo(page, region)
      .getByRole('button', { name: 'Back to the top' })
      .click();

    await expect.poll(() => scrollTop(page)).toBe(0);
    await expect(dataRow(page, region, 0)).toContainText(
      'Draft the launch post',
    );
  });

  test('scrolls to a highlighted row, and then leaves the view alone', async ({
    page,
  }) => {
    await demo(page, region)
      .getByRole('button', { name: 'Highlight task 2,000' })
      .click();
    const highlighted = demo(page, region).locator('[data-highlighted]');
    // TanStack Virtual settles a scroll it made over animation frames, which
    // a busy headless browser can hold back for seconds.
    const slowExpect = expect.configure({ timeout: 15_000 });
    await slowExpect(highlighted).toContainText('#2000');
    await slowExpect(highlighted).toBeInViewport();

    // Away, then back to just above it: the sheet scrolled to the row once,
    // and doesn't pull the view back to it. A row scrolling itself into view
    // as it's drawn again is the unit tests' to catch: here TanStack
    // Virtual's own scroll corrections can cancel it.
    const nearby = (await scrollTop(page)) - 100;
    await scrollTo(page, 0);
    await slowExpect(highlighted).not.toBeAttached();
    await scrollTo(page, nearby);
    await slowExpect(highlighted).toBeAttached();
    await page.waitForTimeout(500);
    expect(Math.abs((await scrollTop(page)) - nearby)).toBeLessThan(30);
  });

  test('keeps an open editor through a long scroll', async ({ page }) => {
    await dataRow(page, region, 1).getByRole('cell').first().click();
    const editor = demo(page, region).getByRole('textbox');
    await editor.fill('Still here');

    // About 1,500 rows down, of the 2,500 loaded.
    await scrollTo(page, 50_000);
    await expect.poll(() => scrollTop(page)).toBeGreaterThan(40_000);
    await expect(editor).toBeFocused();
    await scrollTo(page, 0);

    await expect(editor).toHaveValue('Still here');
    await expect(editor).toBeFocused();
  });

  /** The distance from the sheet's start edge to an element's. */
  const offset = async (page: Page, target: Locator, rtl: boolean) => {
    const [frame, box] = await Promise.all([
      sheet(page).boundingBox(),
      target.boundingBox(),
    ]);
    if (!frame || !box) throw new Error('Not on screen');
    return Math.round(
      rtl ? frame.x + frame.width - (box.x + box.width) : box.x - frame.x,
    );
  };

  // The rows are placed on their own, outside the flow, so check they still
  // line up under the headers and keep the pinned title, both ways round.
  for (const rtl of [false, true]) {
    test(`lines the rows up under their headers, title pinned${rtl ? ', right to left' : ''}`, async ({
      page,
    }) => {
      // Room for the pinned title, 320px, and much more to scroll.
      await page.setViewportSize({ width: 560, height: 800 });
      if (rtl)
        await page.getByRole('button', { name: 'Right to left' }).click();
      const title = dataRow(page, region, 0).getByRole('cell').first();
      const status = dataRow(page, region, 0).getByRole('cell').nth(1);
      const statusHeader = demo(page, region).getByRole('columnheader', {
        name: /^Status/,
      });
      expect(await offset(page, title, rtl)).toBe(40);
      expect(await offset(page, status, rtl)).toBe(
        await offset(page, statusHeader, rtl),
      );

      // Further than the sheet is wide.
      const scrolled = await sheet(page).evaluate(
        (element, dir) => {
          element.scrollBy(dir * element.scrollWidth, 0);
          return Math.abs(element.scrollLeft) > element.clientWidth;
        },
        rtl ? -1 : 1,
      );
      expect(scrolled).toBe(true);
      expect(await offset(page, title, rtl)).toBe(40);
      expect(await offset(page, status, rtl)).toBe(
        await offset(page, statusHeader, rtl),
      );
    });
  }

  test('resizes a column, rows and all', async ({ page }) => {
    const handle = demo(page, region).getByRole('separator', {
      name: 'Resize Status',
    });
    const cell = dataRow(page, region, 0).getByRole('cell').nth(1);
    // The mouse can only reach what's on screen.
    await handle.scrollIntoViewIfNeeded();
    const before = await cell.boundingBox();
    const box = await handle.boundingBox();
    const x = (box?.x ?? 0) + (box?.width ?? 0) / 2;
    const y = (box?.y ?? 0) + (box?.height ?? 0) / 2;

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 5 });
    await page.mouse.up();

    await expect(handle).toHaveAttribute('aria-valuenow', '300');
    expect((await cell.boundingBox())?.width).toBeCloseTo(
      (before?.width ?? 0) + 60,
      0,
    );
  });
});

test.describe('filtering', () => {
  const region = '1,000 rows';
  // Two header rows (the groups, then the columns), then the data rows.
  const rows = (page: Page) => demo(page, region).getByRole('row');
  const filterButton = (page: Page, column: string) =>
    demo(page, region).getByRole('button', { name: `Filter ${column}` });
  const panel = (page: Page, column: string) =>
    page.getByRole('dialog', { name: `Filter ${column}` });

  test('filters by text, ignoring case, then clears', async ({ page }) => {
    await filterButton(page, 'Title').click();
    const input = page.getByRole('textbox', { name: 'Title contains' });
    await expect(input).toBeFocused();

    // "Review the README" and its 99 numbered copies.
    await input.fill('readme');
    await expect(rows(page)).toHaveCount(102);

    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(rows(page)).toHaveCount(1002);
    await expect(filterButton(page, 'Title')).toBeFocused();
  });

  test('picks statuses, with their counts', async ({ page }) => {
    await filterButton(page, 'Status').click();
    const statuses = panel(page, 'Status');

    await statuses.getByRole('checkbox', { name: 'Blocked 250' }).check();
    await expect(rows(page)).toHaveCount(252);
    await statuses.getByRole('checkbox', { name: 'Done 250' }).check();
    await expect(rows(page)).toHaveCount(502);

    // Unpicking everything removes the filter instead of hiding every row.
    await statuses.getByRole('checkbox', { name: 'Blocked' }).uncheck();
    await statuses.getByRole('checkbox', { name: 'Done' }).uncheck();
    await expect(rows(page)).toHaveCount(1002);
  });

  test('combines filters, and keeps them while sorting', async ({ page }) => {
    await filterButton(page, 'Status').click();
    await panel(page, 'Status').getByRole('checkbox', { name: 'Todo' }).check();
    await page.keyboard.press('Escape');

    // Counted within the Status filter: Ada has 50 of the 250 Todo tasks.
    await filterButton(page, 'Owner').click();
    await panel(page, 'Owner')
      .getByRole('checkbox', { name: 'Ada 50' })
      .check();
    await page.keyboard.press('Escape');
    await expect(rows(page)).toHaveCount(52);

    await demo(page, region)
      .getByRole('button', { name: 'Sort Title' })
      .click();
    await expect(rows(page)).toHaveCount(52);
    await expect(rows(page).nth(2).getByRole('cell').first()).toHaveText(
      'Draft the launch post',
    );
  });

  test('works from the keyboard', async ({ page }) => {
    const button = filterButton(page, 'Status');
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('checkbox', { name: 'Blocked' })).toBeFocused();

    await page.keyboard.press('Space');
    await expect(rows(page)).toHaveCount(252);

    await page.keyboard.press('Escape');
    await expect(panel(page, 'Status')).toBeHidden();
    await expect(button).toBeFocused();
  });

  test('says when nothing matches, and clears every filter', async ({
    page,
  }) => {
    await filterButton(page, 'Title').click();
    await page
      .getByRole('textbox', { name: 'Title contains' })
      .fill('no such task');
    // Enter closes the filter, and focus goes back to its button.
    await page.keyboard.press('Enter');
    await expect(panel(page, 'Title')).toBeHidden();
    await expect(filterButton(page, 'Title')).toBeFocused();

    const sheet = demo(page, region);
    await expect(sheet.getByText('No rows match the filters.')).toBeVisible();
    await sheet.getByRole('button', { name: 'Clear filters' }).click();
    await expect(rows(page)).toHaveCount(1002);
  });

  test('Escape closes a filter and stays full screen', async ({ page }) => {
    await page.goto('/?full=large');
    await filterButton(page, 'Owner').click();
    await expect(page.getByRole('checkbox', { name: 'Ada' })).toBeFocused();

    await page.keyboard.press('Escape');

    await expect(panel(page, 'Owner')).toBeHidden();
    await expect(
      demo(page, region).getByRole('button', { name: 'Exit full screen' }),
    ).toBeVisible();
  });

  test('opens under its button, mirrored right to left', async ({ page }) => {
    const button = filterButton(page, 'Status');
    const edges = async () => {
      await button.click();
      const [b, p] = await Promise.all([
        button.boundingBox(),
        panel(page, 'Status').boundingBox(),
      ]);
      await page.keyboard.press('Escape');
      if (!b || !p) throw new Error('Nothing to measure');
      expect(p.y).toBeGreaterThan(b.y);
      return { button: b, panel: p };
    };

    // Lined up with the button's trailing edge: the right, then the left.
    const ltr = await edges();
    expect(
      Math.abs(
        ltr.panel.x + ltr.panel.width - (ltr.button.x + ltr.button.width),
      ),
    ).toBeLessThanOrEqual(1);
    await page.getByRole('button', { name: 'Right to left' }).click();
    const rtl = await edges();
    expect(Math.abs(rtl.panel.x - rtl.button.x)).toBeLessThanOrEqual(1);
  });

  test('accessibility scan with a filter open', async ({ page }) => {
    await filterButton(page, 'Status').click();
    await expect(panel(page, 'Status')).toBeVisible();

    // The header row holds the filter buttons and the open panel.
    const { violations } = await new AxeBuilder({ page })
      .include(
        'section[aria-labelledby="large"] [role="table"] > [role="rowgroup"]:first-child',
      )
      .analyze();

    expect(violations.map((v) => v.id)).toEqual([]);
  });
});

test('mirrors for right-to-left layouts', async ({ page }) => {
  await page.getByRole('button', { name: 'Right to left' }).click();
  const region = demo(page, 'Sorting and row actions');
  const header = region.getByRole('columnheader', { name: /Title/ });
  const handle = region.getByRole('separator', { name: 'Resize Title' });

  // The resize handle sits on the column's trailing edge, which is the left.
  const [headerBox, handleBox] = await Promise.all([
    header.boundingBox(),
    handle.boundingBox(),
  ]);
  expect(handleBox?.x).toBeLessThanOrEqual((headerBox?.x ?? 0) + 1);

  // And the arrow pointing away from the column widens it.
  await handle.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(handle).toHaveAttribute('aria-valuenow', '310');
});

test('dark mode follows the toggle', async ({ page }) => {
  await page.getByRole('button', { name: 'Dark mode' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
});

test('accessibility scan', async ({ page }, testInfo) => {
  // The 1,000-row demo repeats the same markup and makes the scan slow.
  const { violations } = await new AxeBuilder({ page })
    .include('main')
    .exclude('section[aria-labelledby="large"]')
    .analyze();
  await testInfo.attach('axe-violations.json', {
    body: JSON.stringify(violations, null, 2),
    contentType: 'application/json',
  });
  console.log(
    violations
      .map((v) => `axe: ${v.id} (${v.impact}) × ${v.nodes.length}: ${v.help}`)
      .join('\n'),
  );
  expect(violations.map((v) => v.id)).toEqual([]);
});
