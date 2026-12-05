import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createColumnHelper } from '@tanstack/react-table';
import { useSheet, type SheetFeatures } from '@codemancers/sheets';
import { SheetEditableTextCell, SheetTextCell } from '@codemancers/sheets/ui';
import { VirtualSheet } from '@codemancers/sheets/virtual';
import { RtlContext } from '../direction';
import { makeTasks, type Task } from '../data';

const TOTAL = 10_000;
const PAGE = 2_500;
const SERVER = makeTasks(TOTAL);
const HIGHLIGHTED = '2000';

const task = createColumnHelper<SheetFeatures, Task>();
// Wider than the demo, so the pinned title can be seen to hold its place.
const columns = task.columns([
  task.accessor('title', {
    header: 'Title',
    size: 320,
    cell: ({ row }) => (
      <SheetEditableTextCell
        value={row.original.title}
        placeholder="Untitled"
      />
    ),
  }),
  task.accessor('status', {
    header: 'Status',
    size: 240,
    cell: ({ getValue }) => <SheetTextCell muted>{getValue()}</SheetTextCell>,
  }),
  task.accessor('owner', { header: 'Owner', size: 320 }),
  task.accessor('due', { header: 'Due', size: 240 }),
]);

const button =
  'rounded-md border border-zinc-950/10 px-3 py-1.5 text-sm hover:bg-zinc-950/5 dark:border-white/15 dark:hover:bg-white/10';

/**
 * 10,000 rows from a pretend server, 2,500 at a time, in a sheet that draws
 * only the rows on screen.
 */
export function VirtualDemo() {
  const rtl = useContext(RtlContext);
  const [loaded, setLoaded] = useState(PAGE);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const loadMore = useCallback(() => {
    setIsLoadingMore(true);
    timer.current = setTimeout(() => {
      setLoaded((count) => Math.min(TOTAL, count + PAGE));
      setIsLoadingMore(false);
    }, 300);
  }, []);
  const data = useMemo(() => SERVER.slice(0, loaded), [loaded]);

  const sheet = useSheet({
    columnResizeDirection: rtl ? 'rtl' : 'ltr',
    columns,
    data,
    getRowId: (task) => task.id,
    initialState: { columnPinning: { start: ['title'], end: [] } },
  });

  const sheetRef = useRef<HTMLDivElement>(null);
  // Until it's pressed again, so the highlight can be followed far down.
  const [highlighted, setHighlighted] = useState(false);

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 gap-2 border-b border-zinc-950/10 p-2 dark:border-white/10">
        <button
          type="button"
          className={button}
          aria-pressed={highlighted}
          onClick={() => setHighlighted(!highlighted)}
        >
          Highlight task {Number(HIGHLIGHTED).toLocaleString('en')}
        </button>
        <button
          type="button"
          className={button}
          onClick={() => sheetRef.current?.scrollTo({ top: 0 })}
        >
          Back to the top
        </button>
      </div>
      <div className="min-h-0 flex-1">
        <VirtualSheet
          ref={sheetRef}
          instance={sheet}
          enableColumnPinning
          highlightedRowId={highlighted ? HIGHLIGHTED : undefined}
          isLoadingMore={isLoadingMore}
          onEndReached={loaded < TOTAL && !isLoadingMore ? loadMore : undefined}
        />
      </div>
    </div>
  );
}
