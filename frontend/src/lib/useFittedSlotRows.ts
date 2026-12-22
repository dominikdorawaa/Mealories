import { useCallback, useEffect, useLayoutEffect, type RefObject } from 'react';

export const dayColumnWidth = (scroller: HTMLElement) =>
  scroller.querySelector<HTMLElement>('[data-day-column]')?.offsetWidth ?? 0;

export function useFittedSlotRows(scrollRef: RefObject<HTMLElement | null>, visibleDays: number) {
  const fitSlotRows = useCallback(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const width = dayColumnWidth(scroller);
    const first = width ? Math.floor((scroller.scrollLeft + 1) / width) : 0;
    const last = width ? Math.ceil((scroller.scrollLeft + scroller.clientWidth - 1) / width) : visibleDays;
    scroller.querySelectorAll<HTMLElement>('[data-meal-row]').forEach(row => {
      const columns = Array.from(row.children) as HTMLElement[];
      row.style.removeProperty('--slot-fill');
      columns.forEach(column => {
        column.style.removeProperty('max-height');
        column.style.removeProperty('overflow');
      });
      const tallest = Math.max(0, ...columns.slice(first, last).map(column => column.offsetHeight));
      if (tallest === 0) return;
      row.style.setProperty('--slot-fill', `${tallest}px`);
      columns.forEach((column, index) => {
        if (index >= first && index < last) return;
        column.style.maxHeight = `${tallest}px`;
        column.style.overflow = 'hidden';
      });
    });
  }, [scrollRef, visibleDays]);

  useLayoutEffect(() => {
    fitSlotRows();
  });

  useEffect(() => {
    window.addEventListener('resize', fitSlotRows);
    document.fonts?.ready.then(fitSlotRows);
    return () => window.removeEventListener('resize', fitSlotRows);
  }, [fitSlotRows]);

  return fitSlotRows;
}
