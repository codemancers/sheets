'use client';

import { useCallback, useEffect, useRef, type RefObject } from 'react';

/**
 * How close to the end, in pixels, counts as reached: the value in TanStack
 * Table's virtualized infinite scrolling example.
 */
const END_DISTANCE = 500;

/**
 * Calls `onEndReached` once when the sheet is scrolled within 500px of its
 * end, as React Native's `onEndReached` does. It calls again only after the
 * row count changes, or after the sheet is scrolled away from the end and
 * back. Returns the handler for the scroll container's `onScroll`.
 */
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

  // New rows move the end. React Native keys this on the content's length;
  // the row count stands in for it, so placeholder rows don't count.
  useEffect(() => {
    called.current = false;
  }, [rowCount]);
  // Rows that don't fill the sheet can't be scrolled, so check without a
  // scroll too, as TanStack's example does on mount and after each fetch.
  useEffect(() => {
    check();
  }, [check, rowCount]);

  return useCallback(() => {
    // Scrolled away from the end, so reaching it again calls again.
    if (distanceFromEnd() >= END_DISTANCE) called.current = false;
    check();
  }, [distanceFromEnd, check]);
}
