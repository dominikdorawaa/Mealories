import { useCallback, useEffect, useRef, useState } from 'react';

export type ScanOutcome = { open: () => void } | 'unknown';
export type Lookup = { kind: 'lookingUp' | 'unknown' | 'failed'; code: string };

export function useScanLookup(onDetected: (barCode: string) => ScanOutcome | Promise<ScanOutcome>) {
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const request = useRef(0);

  useEffect(
    () => () => {
      request.current += 1;
    },
    [],
  );

  const lookUp = (code: string) => {
    navigator.vibrate?.(40);
    const current = ++request.current;
    const settle = (outcome: ScanOutcome) => {
      if (current !== request.current) return;
      if (outcome === 'unknown') setLookup({ kind: 'unknown', code });
      else outcome.open();
    };
    const result = onDetected(code);
    if (!(result instanceof Promise)) {
      settle(result);
      return;
    }
    setLookup({ kind: 'lookingUp', code });
    result.then(settle, () => {
      if (current === request.current) setLookup({ kind: 'failed', code });
    });
  };

  const reset = useCallback(() => {
    request.current += 1;
    setLookup(null);
  }, []);

  return { lookup, lookUp, reset };
}
