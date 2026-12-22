import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SHOWN_DAYS } from '../components/PlanWeekStrip';
import { addDaysToIsoDate, daysBetweenIsoDates, parseIsoDate, planDays, shiftDate, startOfToday, toIsoDate, todayIsoDate } from './planDates';
import { readPlanReturnPosition, rememberPlanReturnPosition, type PlanReturnPosition } from './planPosition';
import { dayColumnWidth, useFittedSlotRows } from './useFittedSlotRows';
import { useMidnightRollover } from './useMidnightRollover';

export const VISIBLE_DAYS = 3;
const WINDOW_DAYS = 21;
const LEAD_DAYS = 7;
const SCROLL_SETTLE_MS = 150;

const windowAround = (date: Date) => shiftDate(date, -LEAD_DAYS);

const stripWeekWith = (stripStart: string, date: string) => {
  const weeks = Math.floor(daysBetweenIsoDates(stripStart, date) / SHOWN_DAYS);
  return weeks === 0 ? stripStart : addDaysToIsoDate(stripStart, weeks * SHOWN_DAYS);
};

const edgeShift = (index: number) => {
  if (index < LEAD_DAYS) return -LEAD_DAYS;
  return index >= WINDOW_DAYS - LEAD_DAYS ? LEAD_DAYS : 0;
};

const returnPositionAt = (start: Date, index: number, stripStart: string): PlanReturnPosition => {
  const shift = edgeShift(index);
  return { startDate: toIsoDate(shiftDate(start, shift)), visibleIndex: index - shift, stripStart };
};

const jumpTo = (scroller: HTMLElement, left: number) => {
  scroller.classList.remove('scroll-smooth');
  scroller.scrollLeft = left;
  requestAnimationFrame(() => scroller.classList.add('scroll-smooth'));
};

export function usePlanWindow(planReady: boolean) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [returnPosition] = useState(readPlanReturnPosition);
  const [baseDate, setBaseDate] = useState<Date>(() => parseIsoDate(returnPosition?.startDate) ?? windowAround(startOfToday()));
  const [initialVisible] = useState(() => (returnPosition ? Math.min(returnPosition.visibleIndex, WINDOW_DAYS - VISIBLE_DAYS) : LEAD_DAYS));
  const [firstVisible, setFirstVisible] = useState(initialVisible);
  const [settledVisible, setSettledVisible] = useState(initialVisible);
  const [stripStart, setStripStart] = useState(() => returnPosition?.stripStart ?? toIsoDate(shiftDate(baseDate, initialVisible)));
  const shownPlace = useRef({ baseDate, firstVisible, stripStart });
  const pendingScrollIndex = useRef<number | null>(initialVisible);
  const settleTimer = useRef(0);

  const days = planDays(baseDate, WINDOW_DAYS);
  const todayIndex = days.findIndex(day => day.isToday);
  const settledDate = days[settledVisible]?.date ?? toIsoDate(baseDate);
  const [followedDate, setFollowedDate] = useState(settledDate);
  if (followedDate !== settledDate) {
    setFollowedDate(settledDate);
    setStripStart(stripWeekWith(stripStart, settledDate));
  }

  const fitSlotRows = useFittedSlotRows(scrollRef, VISIBLE_DAYS);

  const scrollToDay = (index: number) => {
    const scroller = scrollRef.current;
    setFirstVisible(index);
    if (!scroller) return;
    const left = index * dayColumnWidth(scroller);
    if (typeof scroller.scrollTo === 'function') {
      scroller.scrollTo({ left, behavior: 'smooth' });
      return;
    }
    setSettledVisible(index);
    jumpTo(scroller, left);
  };

  const showWindow = (start: Date, index: number) => {
    pendingScrollIndex.current = index;
    setFirstVisible(index);
    setSettledVisible(index);
    setBaseDate(start);
  };

  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    const index = pendingScrollIndex.current;
    if (!scroller || index === null) return;
    pendingScrollIndex.current = null;
    jumpTo(scroller, index * dayColumnWidth(scroller));
  }, [baseDate, planReady]);

  useEffect(() => {
    shownPlace.current = { baseDate, firstVisible, stripStart };
  }, [baseDate, firstVisible, stripStart]);

  useEffect(() => {
    const rememberShownPlace = () => {
      const shown = shownPlace.current;
      rememberPlanReturnPosition(returnPositionAt(shown.baseDate, shown.firstVisible, shown.stripStart));
    };
    window.addEventListener('pagehide', rememberShownPlace);
    return () => {
      window.removeEventListener('pagehide', rememberShownPlace);
      rememberShownPlace();
    };
  }, []);

  useEffect(() => () => window.clearTimeout(settleTimer.current), []);

  useMidnightRollover(() => {
    setStripStart(todayIsoDate());
    showWindow(windowAround(startOfToday()), LEAD_DAYS);
  });

  const handleScroll = () => {
    const scroller = scrollRef.current;
    const width = scroller ? dayColumnWidth(scroller) : 0;
    if (!scroller || !width) return;
    const index = Math.round(scroller.scrollLeft / width);
    fitSlotRows();
    setFirstVisible(index);
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => {
      const shift = edgeShift(index);
      if (shift === 0) setSettledVisible(index);
      else showWindow(shiftDate(baseDate, shift), index - shift);
    }, SCROLL_SETTLE_MS);
  };

  const selectDay = (date: string) => {
    const index = daysBetweenIsoDates(toIsoDate(baseDate), date);
    if (index >= 0 && index < WINDOW_DAYS) scrollToDay(Math.min(WINDOW_DAYS - VISIBLE_DAYS, index));
    else showWindow(windowAround(parseIsoDate(date) ?? startOfToday()), LEAD_DAYS);
  };

  const swipeStripWeek = (weeks: 1 | -1) => setStripStart(current => addDaysToIsoDate(current, weeks * SHOWN_DAYS));

  const goToToday = () => {
    setStripStart(todayIsoDate());
    if (todayIndex >= 0) scrollToDay(todayIndex);
    else showWindow(windowAround(startOfToday()), LEAD_DAYS);
  };

  return {
    scrollRef,
    days,
    todayIndex,
    todayVisible: todayIndex >= firstVisible && todayIndex < firstVisible + VISIBLE_DAYS,
    visibleStart: days[firstVisible]?.date ?? settledDate,
    settledDays: days.slice(settledVisible, settledVisible + VISIBLE_DAYS),
    stripStart,
    handleScroll,
    selectDay,
    swipeStripWeek,
    goToToday,
  };
}
