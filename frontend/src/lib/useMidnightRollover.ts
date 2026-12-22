import { useEffect, useEffectEvent } from 'react';
import { shiftDate, startOfToday, todayIsoDate } from './planDates';

const AFTER_MIDNIGHT_MS = 1000;

export function useMidnightRollover(onNewDay: () => void) {
  const reportNewDay = useEffectEvent(onNewDay);

  useEffect(() => {
    let shownDay = todayIsoDate();
    let midnightTimer = 0;
    const checkDay = () => {
      const today = todayIsoDate();
      if (today === shownDay) return;
      shownDay = today;
      reportNewDay();
    };
    const checkDayWhenVisible = () => {
      if (document.visibilityState === 'visible') checkDay();
    };
    const scheduleMidnightCheck = () => {
      const nextDay = shiftDate(startOfToday(), 1);
      midnightTimer = window.setTimeout(() => {
        checkDay();
        scheduleMidnightCheck();
      }, nextDay.getTime() - Date.now() + AFTER_MIDNIGHT_MS);
    };
    scheduleMidnightCheck();
    document.addEventListener('visibilitychange', checkDayWhenVisible);
    window.addEventListener('focus', checkDayWhenVisible);
    return () => {
      window.clearTimeout(midnightTimer);
      document.removeEventListener('visibilitychange', checkDayWhenVisible);
      window.removeEventListener('focus', checkDayWhenVisible);
    };
  }, []);
}
