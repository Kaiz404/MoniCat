import { useRef } from 'react';
import type { LayoutChangeEvent, ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { usePageContentTop } from '@/components/ui/page';
import { usePageNumber } from '@/lib/finance/paged';

/** Which page of a paged list is up. Turning it scrolls back to the top of the list, which reports its place through `onListLayout`. */
export function usePagedScroll(listKey: string) {
  const [page, setPage] = usePageNumber(listKey);
  const scroll = useRef<ScrollViewInstance>(null);
  const listY = useRef(0);
  const reduceMotion = useReducedMotion();
  const contentTop = usePageContentTop();
  const onListLayout = (event: LayoutChangeEvent) => {
    listY.current = event.nativeEvent.layout.y;
  };
  const turnPage = (next: number) => {
    setPage(next);
    scroll.current?.scrollTo({
      y: contentTop + listY.current,
      animated: !reduceMotion,
    });
  };
  return { page, turnPage, scroll, onListLayout };
}
