import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useSheet } from '@codemancers/sheets';
import { Sheet } from '@codemancers/sheets/ui';
import { RtlContext } from '../direction';
import { makeTasks } from '../data';
import { taskColumns } from './task-columns';

const TOTAL = 500;
const PAGE = 50;
const SERVER = makeTasks(TOTAL);

/**
 * Rows from a pretend server, a page at a time: the sheet asks for the next
 * page when it's scrolled near its end.
 */
export function LoadMoreDemo() {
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
  const columns = useMemo(() => taskColumns(), []);
  const sheet = useSheet({
    columnResizeDirection: rtl ? 'rtl' : 'ltr',
    columns,
    data,
    getRowId: (task) => task.id,
  });

  return (
    <Sheet
      instance={sheet}
      isLoadingMore={isLoadingMore}
      onEndReached={loaded < TOTAL && !isLoadingMore ? loadMore : undefined}
    />
  );
}
