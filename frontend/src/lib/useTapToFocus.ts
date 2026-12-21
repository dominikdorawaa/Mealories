import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { focusAt, resumeContinuousFocus } from './barcodeCamera';
import { previewPointToFrame, type PreviewPoint } from './barcodeFrames';

export const FOCUS_RESUME_MS = 3000;

export function useTapToFocus(track: MediaStreamTrack | null, enabled: boolean) {
  const [ring, setRing] = useState<PreviewPoint | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const request = useRef(0);

  useEffect(() => {
    request.current += 1;
    return () => {
      request.current += 1;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [track]);

  const focusOnTap = async (event: MouseEvent<HTMLVideoElement>) => {
    if (!track || !enabled) return;
    const current = ++request.current;
    const video = event.currentTarget;
    const box = video.getBoundingClientRect();
    const tap = { x: event.clientX - box.left, y: event.clientY - box.top };
    const point = previewPointToFrame(tap, { width: box.width, height: box.height }, { width: video.videoWidth, height: video.videoHeight });
    if (!(await focusAt(track, point)) || current !== request.current) return;
    setRing(tap);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      setRing(null);
      resumeContinuousFocus(track);
    }, FOCUS_RESUME_MS);
  };

  return { ring, focusOnTap };
}
