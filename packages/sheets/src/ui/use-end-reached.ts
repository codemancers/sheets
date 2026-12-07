'use client';

import { useCallback, useEffect, useRef, type RefObject } from 'react';

// TanStack Table's infinite scrolling example asks within 500px of the end.
const END_DISTANCE = 500;

/** Calls `onEndReached` near the end. Returns the root's scroll handler. */
export function useEndReached(
  scroller: RefObject<HTMLElement | null>,
  {
    onEndReached,
    isLoading,
    isLoadingMore,
    rowCount,
  }: {
    onEndReached?: () => void;
    isLoading: boolean;
    isLoadingMore: boolean;
    rowCount: number;
  },
) {
  const called = useRef(false);

  const distanceFromEnd = useCallback(() => {
    const element = scroller.current;
    // Not laid out, as in jsdom or while hidden: there's no end to be near.
    if (!element || element.clientHeight === 0) return Infinity;
    return element.scrollHeight - element.scrollTop - element.clientHeight;
  }, [scroller]);

  const check = useCallback(() => {
    if (!onEndReached || isLoading || isLoadingMore || called.current) return;
    if (distanceFromEnd() >= END_DISTANCE) return;
    called.current = true;
    onEndReached();
  }, [distanceFromEnd, onEndReached, isLoading, isLoadingMore]);

  // New rows move the end. The row count, not the height, so placeholder
  // rows don't count.
  useEffect(() => {
    called.current = false;
  }, [rowCount]);
  // Rows that don't fill the sheet can't be scrolled: check without a scroll.
  useEffect(() => {
    check();
  }, [check, rowCount]);

  return useCallback(() => {
    if (distanceFromEnd() >= END_DISTANCE) called.current = false;
    check();
  }, [distanceFromEnd, check]);
}
