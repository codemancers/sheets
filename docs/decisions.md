# Decisions

Why `@codemancers/sheets` is built the way it is. [architecture.md](architecture.md) describes how the pieces fit together.

When you make a choice that a future contributor would question, add it here.

## Package

- **One package with four entry points.** The headless hooks (`@codemancers/sheets`), the components (`/ui`), the windowed sheet (`/virtual`) and the theme (`/styles.css`) ship together, so there's one version to install and keep in step. An app that renders its own markup imports the headless entry only, and gets no components or styles.
- **Built with `tsc` to ES modules, with no bundler.** Each source file becomes one module and keeps its `'use client'` directive, which the Next.js App Router needs.
- **No runtime dependencies.** The icons are inlined from Heroicons and Lucide, with their licence notices, and a small `cx` helper replaces `clsx`.
- **TanStack Table is a peer dependency.** Apps import `createColumnHelper` and TanStack's types themselves, and extend `ColumnMeta` and `TableMeta` through module augmentation. Under pnpm an app can only augment a module it has installed. A peer dependency also keeps a single copy of TanStack in the app.
- **TanStack Virtual is an optional peer, behind its own entry.** `VirtualSheet` needs it, and nothing outside `/virtual` imports it, so apps that don't window don't install it. The range starts at 3.13.15, which added `useFlushSync`, the newest option the sheet uses (TanStack Virtual's changelog). The unit and e2e tests pass on it and on the latest.
- **TanStack Table v9.** v8 and v9 can't share a peer range: v9's types take the feature set as their first argument, and its tables are built from registered features. `@codemancers/sheets` 0.2 is the last release for v8.
- **React 19 only.** The apps that use the package are on React 19, so React 18 isn't tested or supported.
- **The components need Tailwind v4.** They're styled with Tailwind classes, and `styles.css` adds those classes to the app's Tailwind build, so there's no separate stylesheet to load or override. An app without Tailwind can add it, or build its own markup on the headless layer.
- **The package ships its source.** `styles.css` contains `@source './'`, which makes the app's Tailwind build scan the package's source files for class names. That only works if `src/` is published.

## API

- **Plain TanStack options and column definitions.** `useSheet` takes everything `useTable` takes, and columns are TanStack `ColumnDef`s. An earlier custom column type covered only part of TanStack, and had to be translated. With the plain API, every TanStack option and guide applies as it is.
- **Sheet defaults that any option overrides:**
  - Sorting and filtering run in the browser. TanStack skips them when `manualSorting` or `manualFiltering` is set, which is how an app sorts or filters on the server.
  - Columns resize live as they're dragged.
  - TanStack's faceting is on, so a values filter can list a column's values and count them. It costs nothing until a filter asks.
- **Options passed as `undefined` are dropped.** TanStack spreads the options over its defaults, so `onSortingChange: undefined` replaced TanStack's internal handler, and sorting and resizing silently did nothing.
- **One fixed feature set.** TanStack v9 includes only registered features, and types every table by its feature set. The sheet registers what it renders with (sorting, column filtering and faceting, sizing, resizing, visibility, column and row pinning) and what v8 gave apps for free that the README documents (global filtering, column order). Apps can't pass their own set: v9's docs type tables and components with one set, and a component can't be typed for any set that includes the sheet's without casting the table's types away. Apps can pass their own `facetedUniqueValues` factory, for counts from a server: it's how TanStack v9's faceting guide does server-side faceting, and the values filter already reads it. TanStack reads a table's features once, when it creates the table, so the sheet takes the factory from the first render. Features the sheet doesn't register, such as row selection, remain unavailable. When an app needs a feature, it's added to the set.
- **Only the sort and filter functions TanStack picks by itself are registered.** v9 resolves a name, and `'auto'`, from the registered functions only, and its full registries are deprecated because they defeat tree-shaking. Registering the ones `'auto'` chooses keeps columns sorting and filtering as they did in v8. Any other function goes straight on the column as its `sortFn` or `filterFn`.
- **A column opts into a header filter through its `filterFn`.** Setting `filterFn: textFilter` or `filterFn: valuesFilter` both filters the column and gives its header the matching control, so one property says what the filter does and what the user sees. Filters aren't on for every column, though TanStack allows that: its `'auto'` filter function is picked from the first row's value, which gives a column of objects or numbers a filter that doesn't work. A `ColumnMeta` flag was the other option, but it would need a matching `filterFn` set alongside it, in a second place to keep in step.
- **Visual settings are `Sheet` props.** `rowHeight`, `highlightedRowId`, `openRowId` and `labels` only affect the rendering, so they aren't table state.
- **Rows are identified by TanStack's `row.id`.** Statuses, staged values, and the highlighted and open rows all use it, so `getRowId` makes them follow a record through sorting and refetches.

## Editing and saving

- **Typing into a focused cell opens it, replacing the value.** That's how a spreadsheet takes data entry: type, press Tab, type again. The W3C's grid pattern also lists letters and F2 as ways into a cell's editor. Space still opens the editor with the value kept, since it's how a button is pressed. The cost is that one stray key and a click away saves a one-character value, because blur saves. Escape undoes it. Only the built-in cells do this; a cell built on `useInlineEdit` calls `beginEdit(draft)` itself.
- **Outcomes show on the cell:**
  - A dot while unsaved, a spinner while saving, a tick once saved, or an error icon with a tooltip. A toast can't say which cell it's about.
  - The cell itself isn't tinted, because in a grid with a few bad values, tinting turns it into a wall of red.
- **Errors stay until the user acts on them.** An error describes something that's still true: the value wasn't saved. So it doesn't expire. The saved tick clears after 2 seconds.
- **A refused value stays on screen.** The cell keeps showing what was typed, next to its error, so a typo is fixed rather than retyped. Committing it again retries the save, even though it hasn't changed.
- **Statuses and staged values live above the table,** in `useCellStatus` and `useRowChanges`. Rows unmount when the data is sorted or refetched, and an unsaved edit has to survive that.
- **Every sheet has a `cellStatus`.** `useSheet` creates one when the app passes none, so a schema always runs and a failure always has somewhere to show. Apps that save per row still pass their own, because `useRowChanges` reports to the same instance.
- **A failed `onCommit` shows like a refused value.** `onCommit` can return `{ error }`, or throw. The editor still closes, and the cell shows the error with the typed value kept for a retry. That's the model existing rows already use, and it works for a new row too. Keeping the editor open instead would put the error icon over the text being typed.
- **`onCancel` means the edit ended with nothing to save.** Escape calls it, and so do Enter and blur with the value unchanged. A new row left empty then removes itself, instead of sitting there until someone finds Escape.
- **Saves go per row.** A cell hands its value to `useRowChanges`, and the app's `onSubmitRow` writes the row. Whether each edit is sent at once (the default) or after a pause is then a flush setting, not a different design.
- **One write per row at a time.** Two writes to the same row can land in either order, and the older value can win. A flush waits for the row's write in flight.
- **A refused write leaves all its fields unsaved.** The API applies a row's fields in one write, so a clash on one field means none of them were saved.
- **`SheetEditableTextCell` stages only with `stage`.** It's also used for new rows, where a commit creates the record, and staging would update a row that doesn't exist yet. `SheetPrimaryCell` stages whenever the sheet has a row buffer.
- **Validation uses Standard Schema:**
  - zod 3.24+, Valibot, ArkType and Yup implement it, so an app passes its schema as it is.
  - The interface is copied into the package, as the spec intends, so there's no dependency.
  - Synchronous schemas are checked synchronously, so a valid value reaches `onCommit` without an extra `await`.
- **Staged and refused values are `unknown`,** so a number, date or select cell can stage its real value instead of a string.
- **Body cells call the column's `cell` function directly.** `flexRender` uses the renderer as the component type. So columns rebuilt on a render, such as an inline array or a `useMemo` whose dependencies changed, remounted every cell and closed any open editor. `SheetCellContent` is one stable component that calls the renderer. Headers still use `flexRender`.
- **Keyboard and IME:**
  - Enter is left to the IME while it's composing, so half-typed Japanese, Chinese or Korean text isn't committed.
  - Tab is left to the browser, and the blur commits. Committing on the keydown removed the input first, so focus landed back on the same cell.
  - After Enter or Escape, focus returns to the cell instead of dropping to the page.

## Rendering and performance

- **Column widths live in one CSS variable.** The root sets `--sheet-columns`, and every row lays out on it. Resizing a column changes that one value, instead of a prop on every row.
- **Labels are compared by value.** Apps pass `labels` inline, a new object on every render. `Sheet` keeps the merged labels while their values are the same, so the context changes only when the text does, and a memoised component that reads them stays still.
- **A drag re-renders only the resize handle.** This follows TanStack v9's [advanced column resizing performance](https://tanstack.com/table/latest/docs/framework/react/guide/column-resizing#advanced-column-resizing-performance) steps, and its performant resizing example. Where the sheet differs from the example:
  - **The selector leaves out only the resize state.** The example's table selects nothing (`() => ({})`), but a sheet re-renders for sorting, filters, pinning, visibility and order. So `useSheet`'s selector returns every other slice, and `table.state` has no widths. Apps read them with `table.atoms.columnSizing.get()`, or subscribe.
  - **`Sheet` also sets `--sheet-columns` when it renders.** The example only writes it in a layout effect, which is enough in a client-only app. Without the render-time value, server-rendered HTML would have no column tracks until hydration, and hiding, showing or moving a column would need the effect to subscribe to more state.
  - **The layout effect depends on `table`.** The example subscribes once, with `[]`. `useTable` returns a new object whenever the app re-renders, so `Sheet`'s effect re-subscribes with the current table instead of keeping the first.
  - **The handle uses the standalone `Subscribe`.** A header's `table` is TanStack's core table, which has no `Subscribe`. TanStack's React Compiler guide says to use the standalone one, with `table.store` as its source.
  - **No `content-visibility: auto` on rows.** The example sets it, but it isn't one of the guide's steps, and it changes how rows off screen are laid out.
  - This replaced a memo that skipped the body while a column was dragged, which the guide now calls the older approach. An app that controls `columnSizing` through `state` re-renders on every resize, and now its rows do too, where the memo skipped them. TanStack's column sizing guide recommends an external atom for owning the widths, and that doesn't re-render the app.
- **New rows stay put through TanStack's row pinning,** not a new-row API. The body renders pinned top and bottom rows around the rest, and an app pins its new row to the bottom, so a sort can't move it. That keeps the plain TanStack API, and works for any row an app wants fixed.
- **The filter panel is a native popover, placed with CSS anchor positioning.** The top layer keeps it from being clipped by the sheet's scroll container, and the browser closes it on a click outside and returns focus to its button, so there's no portal and no positioning code. Anchor positioning has been in every major browser since January 2026.
- **Filter controls mount only while the panel is open.** A checklist counts its column's values when it mounts, so a sheet with many filterable columns doesn't count them all on every render. Mounting on open also lets `autoFocus` move focus into the panel, which content that's always mounted couldn't do.
- **No virtualization yet.** Every row is rendered. The playground's 1,000-row demo shows how that performs. Virtualization is planned for a later release.
- **The add-row button follows the last row,** rather than being pinned to the bottom of the sheet, and sits in the row-number column, where the next row's number would be. It belongs with the rows it adds to, and on a short list a pinned footer left a gap above it. On a long list, you scroll to the end to reach it.
- **No empty gridlines below the last row.** When the rows don't fill the sheet, the space below them stays blank, since empty cells would look like rows that exist.

## Loading more rows

TanStack Table's [virtualized infinite scrolling example](https://tanstack.com/table/latest/docs/framework/react/examples/virtualized-infinite-scrolling) is the pattern: the app fetches pages, and the table asks for the next one near the end. Its guide and examples don't cover the choices below, so each one names where it comes from.

- **The names are the standard ones.** `onEndReached` is React Native's [list callback](https://reactnative.dev/docs/virtualizedlist#onendreached), and TanStack Query's [infinite queries guide](https://tanstack.com/query/latest/docs/framework/react/guides/infinite-queries) uses it to load the next page. `isLoadingMore` sits beside `isLoading`.
- **The app decides whether to fetch,** by passing `onEndReached` only while there's a page to fetch and nothing fetching. There's no "has more" prop. TanStack Query's guide makes the same check inside the handler, since only one fetch can run at a time, but the sheet calls once each time it reaches the end: a call the handler turned down would leave it waiting until it's scrolled away and back. With no handler there's no call to lose, and the sheet calls as soon as one is passed.
- **Called once until the rows change, as React Native does.** React Native calls `onEndReached` once for a given content length, and again after the list is scrolled away from the end and back. The row count stands in for the content length (ours), so the placeholder rows, which change the height, don't call it again. Loading ending doesn't either: a page that failed leaves the same rows, and calling straight away would fetch it again and again. Scrolling away and back retries it.
- **Within 500px of the end, checked on every scroll and whenever the rows, the loading state or the handler change.** That's TanStack's example. Checking when rows arrive matters: rows that don't fill the sheet can't be scrolled, so nothing else would reach the end. The 500px is fixed (ours), where React Native has `onEndReachedThreshold`; no app has needed another value. The callback takes no arguments (ours), where React Native passes `{ distanceFromEnd }`.
- **Not while loading, and not before the sheet is laid out** (ours). A sheet with no height, as in jsdom or while hidden, has nothing to measure.
- **A `ref`, not a reset prop.** Scrolling back to the top for a new search is up to the app, in the handler that changes it, as TanStack's example does when the sort changes. React 19 takes `ref` as a prop, and it reaches the root, which is what scrolls.
- **Two placeholder rows while loading** (ours), the same ones as the loading state.

## Windowing

TanStack Table's [virtualization guide](https://tanstack.com/table/latest/docs/framework/react/guide/virtualization) calls virtualization "a rendering strategy, not a table feature", and its examples use TanStack Virtual. `VirtualSheet` follows them. They don't cover the choices below, so each one names where it comes from.

- **Its own component, sharing `Sheet`'s shell** (ours). Everything but the rows is the same, so both render `SheetShell`, each with its own body. The shell isn't exported, so the body slot isn't public API, and plain `Sheet` renders as it did.
- **Each row placed absolutely, on its own,** as in TanStack Table's virtualized rows example. The example places a row with a transform; the sheet uses `top` (ours), since a transform makes each row a stacking context, and a row covered the error tooltip of the row above. Each row sits in a wrapper that TanStack Virtual measures, since `SheetRow` takes no ref (ours).
- **The header's height is the scroll margin and padding.** The sticky header sits above the rows in the same scroller. TanStack Virtual's API says to measure the margin with `getBoundingClientRect()` or a ResizeObserver, and uses `scrollPaddingStart` for what scrolling to a row must clear.
- **The scroller is found from the rows' own element** (ours). TanStack Virtual looks for it in the body's layout effects, and the root's ref isn't attached until after them.
- **Rows are measured as they're drawn,** with `measureElement`, as TanStack Table's guide does for dynamic row heights: a row is at least `rowHeight`, and taller when its content wraps. `estimateSize`, the guess before a row is measured, is `rowHeight` (ours). TanStack Virtual's API suggests guessing large, but a row has no largest size.
- **A row with focus stays drawn** (ours, with `rangeExtractor`, which TanStack Virtual offers for drawing items outside the visible range). An open editor would otherwise unmount, and lose what was typed, when it scrolled away.
- **`highlightedRowId` scrolls once per id,** with `scrollToIndex`, as soon as the row is among the rows (ours). `SheetRow` scrolls itself into view when it mounts highlighted. In a window a row mounts each time it scrolls back in, which would pull the sheet back to it, so an internal context turns that off for `VirtualSheet` only.
- **`aria-rowcount` and `aria-rowindex`,** as WAI-ARIA asks when rows are missing from the page. The count is -1, WAI-ARIA's value for an unknown count, while `onEndReached` is passed or `isLoadingMore` is set: with the README's recipe, a handler means there are more pages (ours). During a background refetch the recipe passes none, so the count is the rows loaded until it ends. While loading or empty, every row is on the page, so there's no count.
- **The server renders the first 25 rows:** the 20 that fill an assumed height, 20 rows of `rowHeight` (ours), passed as TanStack Virtual's `initialRect`, which its docs give for running on a server, and the 5 it draws ahead (`overscan`).
- **`useFlushSync: false`,** as TanStack Virtual's React docs advise for React 19.
- **Not in the first version:** windowing columns, passing TanStack Virtual's options through, and a sticky add row.

## Accessibility and languages

- **ARIA table roles and announcements:**
  - Row numbers are row headers.
  - Headers report their sort order with `aria-sort`.
  - Cell statuses are announced, errors with `role="alert"`.
  - The loading skeleton is hidden, and the body is marked `aria-busy` instead.
- **Keyboard resizing.** Each resize handle is a focusable separator that announces its width:
  - The arrow keys resize the column, by bigger steps with Shift.
  - A double-click resets the width.
- **Zero axe violations.** The end-to-end suite runs a strict axe scan, and CI fails on any violation.
- **Translatable text.** The sheet's own strings come from the `labels` prop, which has English defaults. Cells and hooks take their text as props or options.
- **Right-to-left.** Logical classes such as `border-e` and `ps-2` mirror the layout under `dir="rtl"`, and TanStack's `columnResizeDirection` makes resizing and the arrow keys match.

## Moving columns

TanStack's [column ordering guide](https://tanstack.com/table/latest/docs/framework/react/guide/column-ordering) covers the state (`columnOrder`, `setColumnOrder`) and suggests the browser's own drag events for no dependencies, with Material React Table as the example. It says nothing about the choices below, so each one names where it comes from.

- **Off by default** (ours). Existing sheets don't gain a handle in every header until an app asks with `enableColumnOrdering`. Material React Table is off by default too; MUI X and AG Grid are on.
- **A column opts out through `meta`.** TanStack has no ordering flag, and `meta` is its place for custom column options. The sheet reads the key without typing `meta` (ours). Typing it through the sheet's feature set with `metaHelper`, TanStack v9's per-table way, stopped apps' `meta` values typed with an interface from compiling, so the key isn't type-checked; apps that type `meta` themselves add it. Material React Table, MUI X (`disableReorder`) and AG Grid (`suppressMovable`, `lockPosition`) all opt out per column. Nothing is fixed by default: apps already on the sheet have data columns without an accessor, so "no accessor" couldn't mean "fixed".
- **Fixed columns stay put, and others move around them** (ours). AG Grid's `lockPosition` is the nearest, but it only pins a column to an edge.
- **A column stays in its group.** This is MUI X's default (`freeReordering` off). AG Grid and TanStack split a group instead. A column outside a group steps over a whole group (ours). It only limits moves made in the sheet: an order an app sets can still split a group.
- **A menu, not plain arrow keys.** WCAG 2.2's [dragging movements](https://www.w3.org/TR/WCAG22/#dragging-movements) needs a way to move without dragging, with one pointer. [F108](https://www.w3.org/WAI/WCAG22/Techniques/failures/F108)'s first example is a list that only reorders by dragging. Chrome's [drag-and-drop guide](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/drag-and-drop) calls movement controls or an actions menu the best default for screen readers, which take plain arrow keys for themselves. Atlassian's [guidelines](https://atlassian.design/components/pragmatic-drag-and-drop/accessibility-guidelines) turn the drag handle into the menu's button when moving is the only action; a header also sorts and filters, so this is adapted from them.
- **Left and right follow the screen.** Right to left, "Move left" moves the column later in the order. Chrome's guide and MUI X do the same.
- **The menu closes after each move.** It's a native popover inside the header, and a popover is hidden without a `toggle` event when React moves its header node, which the spike showed. Closing it first keeps React's state right, and focus goes back to the grip.
- **Moved on drop, not when the drag ends,** so Escape moves nothing (ours). Material React Table moves on drag end.
- **One live region per sheet, beside the table.** The table may hold only rows, and a region in each header would put the message in the header's name. The message waits half a second, as Chrome's guide advises, so the focus returning to the grip doesn't talk over it.
- **The look:** a grip that shows on hover or focus, and always on touch screens, where the menu is the way to move. A 24 px target, per WCAG 2.2's [target size](https://www.w3.org/TR/WCAG22/#target-size-minimum). A 2 px line marks where the column will land, as in Atlassian's [design guidelines](https://atlassian.design/components/pragmatic-drag-and-drop/design-guidelines), in `sheet-accent`.
- **Scrolling at the edge is left to the browser.** Chromium scrolls the sheet during a drag; Firefox and WebKit didn't in Playwright. The menu reaches every column either way.

## Hiding and pinning columns

TanStack's [column visibility](https://tanstack.com/table/latest/docs/framework/react/guide/column-visibility) and [column pinning](https://tanstack.com/table/latest/docs/framework/react/guide/column-pinning) guides cover the state and the APIs. The pinning guide offers sticky cells in one table, or a separate table per region. The choices below are ours unless they name a source.

- **Off by default, behind one header menu.** `enableColumnHiding` and `enableColumnPinning` add items to a "…" menu, so a header gains one button, not two. Existing sheets don't change until an app asks.
- **The columns list is in the sheet's corner.** A hidden column has no header, so the way back can't be in one, and the sheet has no toolbar. The empty corner above the row numbers is in every sheet, so turning on hiding always brings the way back with it; a list the app had to place could be forgotten. Airtable and Notion bring columns back from a list too. Google Sheets has none: it leaves arrows where a column was hidden, which are small targets and hard to find with a screen reader. `SheetColumnsMenu` stays exported for an app that wants the list in its own toolbar. The checklist follows the TanStack guide's example.
- **Right-click opens the header's menu,** as Google Sheets does, alongside the "…" button, which touch screens need. It opens on `pointerup` where the browser fires `contextmenu` on press: the popover's light dismiss treats the release as a click outside. Headers without a menu keep the browser's own.
- **The pinned edge is the last column's own border, darker.** A second line beside the border made the divider look thick.
- **Sticky cells in one grid,** not split tables. Each region in its own table would need three scroll containers kept in step, and rows of different heights to line up. With sticky cells, every row stays one grid row.
- **Offsets are CSS variables,** written with `--sheet-columns`. Resizing doesn't re-render the sheet, so an offset read from `column.getStart()` when it renders would go stale while a pinned column is resized.
- **Tracks follow pinning.** In v9, `getHeaderGroups()` and `row.getVisibleCells()` put pinned columns first, but `getVisibleLeafColumns()` doesn't. The tracks are built from the start, center and end lists instead, or the widths would land on the wrong columns.
- **Rows as wide as their columns.** A sticky cell can't leave its row. Rows were as wide as the sheet, so a pinned cell slid away once the sheet scrolled further than it is wide. The rowgroups are now `w-max min-w-full`.
- **The row tint is a variable.** Pinned cells need an opaque background, or the columns scrolling under them show through, and an opaque cell would hide the row's hover, open and highlight tints. The row sets `--sheet-row-tint`, and pinned cells paint it over `sheet-bg`. It's registered with `@property`, so it still fades.
- **Focus scrolls clear of the pinned columns** through `scroll-padding` on the sheet, the usual fix for content under a sticky bar ([WCAG 2.2 focus not obscured](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum)). A `scroll-margin` on the cells doesn't work: browsers scroll to a focused element only when it's outside the scroll area, and one under a pinned column isn't. A pinned cell always sits inside the padding, so focusing it would scroll the sheet back to the start. The padding drops to zero while focus is in a pinned cell (`:has([data-pinned]:focus-within)`).
- **Start only.** Keeping the name column in view was the request. The end region is registered, because TanStack registers both, but isn't kept in view.
- **The row numbers stay in view while a column is pinned,** or there'd be a gap where they scrolled away. With nothing pinned, they scroll as before.
- **A pinned column can't be moved,** and doesn't take drops. Pinning orders it ahead of `columnOrder`, so a move would change the state and nothing on screen.
- **The menu pins only columns outside a group.** Pinning one column of a group splits the group's header in TanStack, and a group header spanning pinned and scrolling columns can't be sticky.
- **Focus after hiding** moves to the next column's menu button, or the previous one, before the header goes, so it isn't lost with it. After pinning or unpinning, a layout effect puts focus back on the button, because React may move its element to reorder the columns.

## Styling

- **Theme tokens.** Every colour comes from a `--color-sheet-*` token, declared with Tailwind's `@theme`. An app restyles the sheet by redefining tokens, or maps them to its design system's variables with `@theme inline`. The defaults keep the original look.
- **Dark mode through `dark:`.** Tokens that change in dark mode have a `-dark` partner, applied with Tailwind's `dark:` variant, so the app's own dark-mode setting decides when it's used.

## Opening rows

- **A hook, not a drawer.** `useRowDrawer` holds which row is open, and apps render their own drawer, side panel or dialog. The hook handles the parts that are easy to get wrong: returning focus to whatever opened the row, and letting the app keep the open row in the URL. The playground's drawer is an example, not part of the package.

## Repository

- **Nx conventions:**
  - Nx plugins infer each project's targets from its config files.
  - Project names are the package names, and local packages are linked with `workspace:*`.
  - `nx sync` keeps the TypeScript project references up to date.
  - CI runs only the tasks a change affects.
- **The workspace runs on the package's source.** The custom `@codemancers/source` export condition points the playground and TypeScript at `src`, so there's no build step while developing.
- **knip checks for dead code in CI.**
- **pnpm is pinned** through `packageManager` in `package.json`.
- **Prettier skips `pnpm-lock.yaml`,** so pnpm is the only thing that writes it.
- **Releases publish from GitHub Actions through npm's trusted publishing.** No npm token is stored, so there's none to leak or rotate.
- **A GitHub release starts a release, not Nx Release.** Nx Release versions, commits and tags in one local step, but every change here goes through a pull request. So the version is bumped in a pull request, and publishing a GitHub release afterwards also gives each version its release notes.
- **0.x until the API settles.** Until 1.0, a breaking change bumps the minor version.
