import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { isCameraSupported, openBarcodeCamera, stopCamera, tuneBarcodeCamera, type CameraTuning } from './barcodeCamera';
import { createBarcodeReader, createReadConfirmer } from './barcodeDetection';
import { bandInFrame } from './barcodeFrames';

export type CameraFailure = 'denied' | 'unavailable' | 'engineFailed';
export type CameraStatus = 'starting' | 'scanning' | CameraFailure;

export const SCAN_INTERVAL_MS = 30;

const NO_TUNING: CameraTuning = { torchSupported: false, zoom: null, tapToFocus: false };

function failureOf(error: unknown): CameraFailure {
  const name = error instanceof Error ? error.name : '';
  return name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'unavailable';
}

function bandRegion(video: HTMLVideoElement, band: HTMLElement | null) {
  if (!band) return null;
  const box = band.getBoundingClientRect();
  const view = video.getBoundingClientRect();
  return bandInFrame(
    { left: box.left - view.left, top: box.top - view.top, width: box.width, height: box.height },
    { width: view.width, height: view.height },
    { width: video.videoWidth, height: video.videoHeight },
  );
}

export function useBarcodeCamera(
  videoRef: RefObject<HTMLVideoElement | null>,
  bandRef: RefObject<HTMLElement | null>,
  onCode: (code: string) => void,
) {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<CameraStatus>('starting');
  const [track, setTrack] = useState<MediaStreamTrack | null>(null);
  const [tuning, setTuning] = useState(NO_TUNING);
  const onCodeRef = useRef(onCode);
  const pausedRef = useRef(false);
  const confirmRef = useRef(createReadConfirmer());

  useEffect(() => {
    onCodeRef.current = onCode;
  }, [onCode]);

  useEffect(() => {
    let finished = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stream: MediaStream | null = null;
    const video = videoRef.current;

    if (!video || !isCameraSupported()) {
      setStatus('unavailable');
      return;
    }

    const scanWith = (reader: Awaited<ReturnType<typeof createBarcodeReader>>) => {
      const scan = async () => {
        if (finished) return;
        const band = pausedRef.current ? null : bandRegion(video, bandRef.current);
        if (band) {
          try {
            for (const barcode of await reader.detect(video, band)) {
              const code = confirmRef.current(barcode.rawValue);
              if (code && !finished && !pausedRef.current) {
                pausedRef.current = true;
                onCodeRef.current(code);
                break;
              }
            }
          } catch {
            if (finished) return;
          }
        }
        if (!finished) timer = setTimeout(scan, SCAN_INTERVAL_MS);
      };
      scan();
    };

    const start = async () => {
      try {
        stream = await openBarcodeCamera();
      } catch (error) {
        if (!finished) setStatus(failureOf(error));
        return;
      }
      if (finished) {
        stopCamera(stream);
        return;
      }
      const videoTrack = stream.getVideoTracks()[0] ?? null;
      video.srcObject = stream;
      try {
        await video.play();
      } catch {
        if (!finished) setStatus('unavailable');
        return;
      }
      if (videoTrack) {
        const tuned = await tuneBarcodeCamera(videoTrack);
        if (finished) return;
        setTrack(videoTrack);
        setTuning(tuned);
      }
      let reader;
      try {
        reader = await createBarcodeReader();
      } catch {
        if (!finished) setStatus('engineFailed');
        return;
      }
      if (finished) return;
      setStatus('scanning');
      scanWith(reader);
    };

    start();

    return () => {
      finished = true;
      if (timer) clearTimeout(timer);
      stopCamera(stream);
      setTrack(null);
    };
  }, [attempt, videoRef, bandRef]);

  const pause = useCallback(() => {
    pausedRef.current = true;
  }, []);

  const resume = useCallback(() => {
    confirmRef.current = createReadConfirmer();
    pausedRef.current = false;
  }, []);

  const retry = useCallback(() => {
    setStatus('starting');
    setAttempt(value => value + 1);
  }, []);

  return { status, track, tuning, pause, resume, retry };
}
