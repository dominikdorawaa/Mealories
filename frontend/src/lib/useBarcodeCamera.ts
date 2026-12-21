import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  CLOSE_UP_ZOOM,
  DEFAULT_ZOOM,
  clampZoom,
  isCameraSupported,
  openBarcodeCamera,
  setTorch,
  setZoom,
  stopCamera,
  tuneBarcodeCamera,
  type CameraTuning,
} from './barcodeCamera';
import { createBarcodeReader, createReadConfirmer, type BarcodeReader } from './barcodeDetection';
import { bandInFrame } from './barcodeFrames';

export type CameraFailure = 'denied' | 'unavailable' | 'engineFailed';
export type CameraStatus = { kind: 'starting' } | { kind: 'scanning' } | { kind: 'failed'; failure: CameraFailure };

export interface ZoomLevel {
  value: number;
  closeUp: boolean;
}

export const SCAN_INTERVAL_MS = 30;

const STARTING: CameraStatus = { kind: 'starting' };
const NO_TUNING: CameraTuning = { torchSupported: false, zoom: null, tapToFocus: false };

function failed(failure: CameraFailure): CameraStatus {
  return { kind: 'failed', failure };
}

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
  const [status, setStatus] = useState<CameraStatus>(STARTING);
  const [track, setTrack] = useState<MediaStreamTrack | null>(null);
  const [tuning, setTuning] = useState(NO_TUNING);
  const [torchOn, setTorchOn] = useState(false);
  const [closeUp, setCloseUp] = useState(false);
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
      setStatus(failed('unavailable'));
      return;
    }

    const scanWith = (reader: BarcodeReader) => {
      const scan = async () => {
        if (finished) return;
        const band = pausedRef.current ? null : bandRegion(video, bandRef.current);
        const found = band ? await reader.detect(video, band).catch(() => []) : [];
        for (const barcode of found) {
          const code = confirmRef.current(barcode.rawValue);
          if (code && !finished && !pausedRef.current) {
            pausedRef.current = true;
            onCodeRef.current(code);
            break;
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
        if (!finished) setStatus(failed(failureOf(error)));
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
        if (!finished) setStatus(failed('unavailable'));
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
        if (!finished) setStatus(failed('engineFailed'));
        return;
      }
      if (finished) return;
      setStatus({ kind: 'scanning' });
      scanWith(reader);
    };

    start();

    return () => {
      finished = true;
      if (timer) clearTimeout(timer);
      stopCamera(stream);
      setTrack(null);
      setTuning(NO_TUNING);
      setTorchOn(false);
      setCloseUp(false);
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
    resume();
    setStatus(STARTING);
    setAttempt(value => value + 1);
  }, [resume]);

  const toggleTorch = async () => {
    if (track && (await setTorch(track, !torchOn))) setTorchOn(!torchOn);
  };

  const zoomLevels: ZoomLevel[] = tuning.zoom
    ? [
        { value: clampZoom(tuning.zoom, DEFAULT_ZOOM), closeUp: false },
        { value: clampZoom(tuning.zoom, CLOSE_UP_ZOOM), closeUp: true },
      ]
    : [];

  const chooseZoom = async (level: ZoomLevel) => {
    if (track && level.closeUp !== closeUp && (await setZoom(track, level.value))) setCloseUp(level.closeUp);
  };

  return {
    status,
    track,
    tapToFocus: tuning.tapToFocus,
    torch: { supported: tuning.torchSupported, on: torchOn, toggle: toggleTorch },
    zoom: { levels: zoomLevels, closeUp, choose: chooseZoom },
    pause,
    resume,
    retry,
  };
}
