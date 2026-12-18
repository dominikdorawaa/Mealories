import { useCallback, useEffect, useRef, useState } from 'react';

export const BOUGHT_DELAY_MS = 1000;

export function useJustChecked() {
  const [ids, setIds] = useState<string[]>([]);
  const timers = useRef(new Map<string, number>());

  const forget = useCallback((id: string) => {
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setIds(current => current.filter(other => other !== id));
  }, []);

  const keepInPlace = useCallback((id: string) => {
    forget(id);
    setIds(current => [...current, id]);
    timers.current.set(id, window.setTimeout(() => forget(id), BOUGHT_DELAY_MS));
  }, [forget]);

  useEffect(() => {
    const running = timers.current;
    return () => running.forEach(timer => window.clearTimeout(timer));
  }, []);

  return { justChecked: ids, keepInPlace, forget };
}
