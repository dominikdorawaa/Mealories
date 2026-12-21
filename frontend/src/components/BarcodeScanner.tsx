import { useEffect, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react';
import { t, type MessageKey } from '../i18n';
import { useCloseOnBack } from '../lib/backNavigation';
import { isValidBarCode } from '../lib/nutritionCheck';
import { normalizeBarCode } from '../lib/barcodeLookup';
import {
  CLOSE_UP_ZOOM,
  DEFAULT_ZOOM,
  clampZoom,
  focusAt,
  isCameraSupported,
  openBarcodeCamera,
  previewPointToFrame,
  resumeContinuousFocus,
  setTorch,
  setZoom,
  stopCamera,
  tuneBarcodeCamera,
  type PreviewPoint,
  type ZoomRange,
} from '../lib/barcodeCamera';
import { createBarcodeReader, createReadConfirmer } from '../lib/barcodeDetection';
import { bandInFrame } from '../lib/barcodeFrames';
import { TextField } from './TextField';

export type ScanOutcome = { open: () => void } | 'unknown';

interface BarcodeScannerProps {
  onDetected: (barCode: string) => void | Promise<ScanOutcome>;
  onAddProduct?: (barCode: string) => void;
  onClose: () => void;
}

type CameraState = 'starting' | 'scanning' | 'denied' | 'unavailable' | 'engineFailed';
type FailedCamera = Exclude<CameraState, 'starting' | 'scanning'>;

type Phase =
  | { kind: 'scanning' }
  | { kind: 'lookingUp'; code: string }
  | { kind: 'unknown'; code: string }
  | { kind: 'failed'; code: string };

export const SCAN_INTERVAL_MS = 30;
export const FOCUS_RESUME_MS = 3000;
export const MANUAL_ENTRY_DELAY_MS = 8000;

const CAMERA_FAILURES: Record<FailedCamera, { title: MessageKey; body: MessageKey }> = {
  denied: { title: 'scanner.permissionDeniedTitle', body: 'scanner.permissionDenied' },
  unavailable: { title: 'scanner.noCameraTitle', body: 'scanner.noCamera' },
  engineFailed: { title: 'scanner.engineFailedTitle', body: 'scanner.engineFailed' },
};

const GLASS = 'bg-black/55 backdrop-blur-md text-white';
const ROUND_BUTTON = `w-11 h-11 rounded-full flex items-center justify-center active:scale-90 transition-transform ${GLASS}`;
const SHEET_BUTTON = 'h-12 w-full rounded-full font-bold text-[15px] flex items-center justify-center gap-2 active:scale-[0.98] transition-transform';
const PRIMARY_BUTTON = `${SHEET_BUTTON} bg-primary text-on-primary`;
const TONAL_BUTTON = `${SHEET_BUTTON} bg-surface-container-high text-on-surface`;

function cameraErrorState(error: unknown): CameraState {
  const name = error instanceof Error ? error.name : '';
  return name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'unavailable';
}

function isFailedCamera(state: CameraState): state is FailedCamera {
  return state in CAMERA_FAILURES;
}

function Icon({ name }: { name: string }) {
  return (
    <span aria-hidden="true" className="material-symbols-outlined text-[22px]">
      {name}
    </span>
  );
}

function Sheet({ children }: { children: ReactNode }) {
  return (
    <div
      data-testid="scanner-sheet"
      className="absolute inset-x-0 bottom-0 bg-surface-container-lowest text-on-surface rounded-t-[28px] px-5 pt-3 pb-[max(1.75rem,env(safe-area-inset-bottom))] flex flex-col gap-3.5 animate-slide-up"
    >
      <div aria-hidden="true" className="self-center w-9 h-1 rounded-full bg-surface-container-highest" />
      {children}
    </div>
  );
}

function ZoomButton({ label, zoom, pressed, onSelect }: { label: MessageKey; zoom: number; pressed: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={pressed}
      aria-label={t(label)}
      className={`w-11 h-11 rounded-full text-sm font-bold ${pressed ? 'bg-white text-black' : 'text-white'}`}
    >
      {`${zoom}x`}
    </button>
  );
}

export function BarcodeScanner({ onDetected, onAddProduct, onClose }: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const bandRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const onDetectedRef = useRef(onDetected);
  const handleCodeRef = useRef<(code: string) => void>(() => undefined);
  const pausedRef = useRef(false);
  const confirmRef = useRef(createReadConfirmer());
  const lookupRequest = useRef(0);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusRequest = useRef(0);
  const [attempt, setAttempt] = useState(0);
  const [cameraState, setCameraState] = useState<CameraState>('starting');
  const [phase, setPhase] = useState<Phase>({ kind: 'scanning' });
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomRange, setZoomRange] = useState<ZoomRange | null>(null);
  const [closeUp, setCloseUp] = useState(false);
  const [tapToFocus, setTapToFocus] = useState(false);
  const [focusRing, setFocusRing] = useState<PreviewPoint | null>(null);
  const [stuck, setStuck] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [manualError, setManualError] = useState(false);
  useCloseOnBack(manualOpen, () => setManualOpen(false));

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    let finished = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const video = videoRef.current;

    if (!video || !isCameraSupported()) {
      setCameraState('unavailable');
      return;
    }

    const bandRegion = () => {
      const band = bandRef.current?.getBoundingClientRect();
      if (!band) return null;
      const view = video.getBoundingClientRect();
      return bandInFrame(
        { left: band.left - view.left, top: band.top - view.top, width: band.width, height: band.height },
        { width: view.width, height: view.height },
        { width: video.videoWidth, height: video.videoHeight },
      );
    };

    const start = async () => {
      let stream: MediaStream;
      try {
        stream = await openBarcodeCamera();
      } catch (error) {
        if (!finished) setCameraState(cameraErrorState(error));
        return;
      }
      if (finished) {
        stopCamera(stream);
        return;
      }
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      trackRef.current = track ?? null;
      video.srcObject = stream;
      try {
        await video.play();
      } catch {
        if (!finished) setCameraState('unavailable');
        return;
      }
      if (track) {
        const tuning = await tuneBarcodeCamera(track);
        if (!finished) {
          setTorchSupported(tuning.torchSupported);
          setZoomRange(tuning.zoom);
          setTapToFocus(tuning.tapToFocus);
        }
      }

      let reader;
      try {
        reader = await createBarcodeReader();
      } catch {
        if (!finished) setCameraState('engineFailed');
        return;
      }
      if (finished) return;
      setCameraState('scanning');

      const scan = async () => {
        if (finished) return;
        const band = pausedRef.current ? null : bandRegion();
        if (band) {
          try {
            for (const barcode of await reader.detect(video, band)) {
              const code = confirmRef.current(barcode.rawValue);
              if (code && !finished && !pausedRef.current) {
                handleCodeRef.current(code);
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

    start();

    return () => {
      finished = true;
      if (timer) clearTimeout(timer);
      stopCamera(streamRef.current);
      streamRef.current = null;
      trackRef.current = null;
    };
  }, [attempt]);

  useEffect(
    () => () => {
      lookupRequest.current += 1;
      if (focusTimer.current) clearTimeout(focusTimer.current);
    },
    [],
  );

  const searching = cameraState === 'scanning' && phase.kind === 'scanning';

  useEffect(() => {
    if (!searching || stuck) return;
    const timer = setTimeout(() => setStuck(true), MANUAL_ENTRY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [searching, stuck]);

  const handleCode = (code: string) => {
    pausedRef.current = true;
    navigator.vibrate?.(40);
    const result = onDetectedRef.current(code);
    if (!result) {
      stopCamera(streamRef.current);
      return;
    }
    const request = ++lookupRequest.current;
    setPhase({ kind: 'lookingUp', code });
    result.then(
      outcome => {
        if (request !== lookupRequest.current) return;
        if (outcome === 'unknown') setPhase({ kind: 'unknown', code });
        else outcome.open();
      },
      () => {
        if (request === lookupRequest.current) setPhase({ kind: 'failed', code });
      },
    );
  };
  useEffect(() => {
    handleCodeRef.current = handleCode;
  });

  const scanAgain = () => {
    lookupRequest.current += 1;
    confirmRef.current = createReadConfirmer();
    pausedRef.current = false;
    setPhase({ kind: 'scanning' });
  };

  const retryCamera = () => {
    setCameraState('starting');
    setAttempt(value => value + 1);
  };

  const toggleTorch = async () => {
    const track = trackRef.current;
    if (!track) return;
    if (await setTorch(track, !torchOn)) setTorchOn(!torchOn);
  };

  const chooseZoom = async (wantCloseUp: boolean) => {
    const track = trackRef.current;
    if (!track || !zoomRange || wantCloseUp === closeUp) return;
    if (await setZoom(track, clampZoom(zoomRange, wantCloseUp ? CLOSE_UP_ZOOM : DEFAULT_ZOOM))) setCloseUp(wantCloseUp);
  };

  const chooseNormalZoom = () => chooseZoom(false);
  const chooseCloseUpZoom = () => chooseZoom(true);

  const focusOnTap = async (event: MouseEvent<HTMLVideoElement>) => {
    const track = trackRef.current;
    const video = event.currentTarget;
    if (!track || !tapToFocus || !searching) return;
    const request = ++focusRequest.current;
    const box = video.getBoundingClientRect();
    const tap = { x: event.clientX - box.left, y: event.clientY - box.top };
    const point = previewPointToFrame(tap, { width: box.width, height: box.height }, { width: video.videoWidth, height: video.videoHeight });
    if (!(await focusAt(track, point)) || trackRef.current !== track || request !== focusRequest.current) return;
    setFocusRing(tap);
    if (focusTimer.current) clearTimeout(focusTimer.current);
    focusTimer.current = setTimeout(() => {
      focusTimer.current = null;
      setFocusRing(null);
      resumeContinuousFocus(track);
    }, FOCUS_RESUME_MS);
  };

  const submitManualCode = (event: FormEvent) => {
    event.preventDefault();
    const code = normalizeBarCode(manualCode);
    if (!isValidBarCode(code)) {
      setManualError(true);
      return;
    }
    setManualOpen(false);
    handleCode(code);
  };

  const failure = isFailedCamera(cameraState) ? CAMERA_FAILURES[cameraState] : null;
  const showTypeCode = stuck && searching;
  const lineColor = phase.kind === 'lookingUp' ? 'bg-emerald-300 shadow-[0_0_6px_rgb(110_231_183)]' : phase.kind === 'scanning' ? 'bg-white shadow-[0_0_6px_white]' : 'bg-white/40';
  const hint = stuck ? (tapToFocus ? 'scanner.stuckHintTapToFocus' : 'scanner.stuckHint') : tapToFocus ? 'scanner.aimHintTapToFocus' : 'scanner.aimHint';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('scanner.title')}
      data-scroll-lock
      className="fixed inset-0 z-[250] overflow-hidden bg-black text-white select-none animate-fade-in"
    >
      <video
        ref={videoRef}
        data-testid="scanner-preview"
        onClick={focusOnTap}
        className="absolute inset-0 w-full h-full object-cover"
        muted
        playsInline
        autoPlay
      />

      {(cameraState === 'scanning' || cameraState === 'starting') && (
        <>
          <div
            ref={bandRef}
            data-testid="scanner-band"
            className="pointer-events-none absolute inset-x-6 top-[45%] -translate-y-1/2 h-39 rounded-[20px] shadow-[0_0_0_100vmax_rgba(0,0,0,0.82)]"
          >
            <div className={`absolute inset-x-5 top-1/2 h-[1.5px] rounded-full ${lineColor} ${phase.kind === 'scanning' ? 'animate-scan-blink' : ''}`} />
          </div>
          {searching && (
            <div className="pointer-events-none absolute inset-x-0 top-[calc(45%+5.75rem)] flex justify-center px-10">
              <p className={`px-3.5 py-2 rounded-2xl text-center text-[13px] font-medium ${GLASS}`}>{t(hint)}</p>
            </div>
          )}
          {focusRing && (
            <div
              key={`${focusRing.x}:${focusRing.y}`}
              data-testid="scanner-focus-ring"
              aria-hidden="true"
              style={{ left: `${focusRing.x}px`, top: `${focusRing.y}px` }}
              className="pointer-events-none absolute w-16 h-16 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white animate-fade-in"
            />
          )}
        </>
      )}

      {cameraState === 'starting' && (
        <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm font-medium text-white/80">{t('scanner.starting')}</p>
      )}

      {failure && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3.5 px-8 pb-24 text-center">
          <div className="w-20 h-20 rounded-full bg-white/10 flex items-center justify-center">
            <span aria-hidden="true" className="material-symbols-outlined text-[40px]">no_photography</span>
          </div>
          <h2 className="m-0 font-headline font-bold text-xl text-white">{t(failure.title)}</h2>
          <p className="m-0 text-sm leading-5 text-white/75">{t(failure.body)}</p>
        </div>
      )}

      <div className="absolute inset-x-4 top-[max(1rem,env(safe-area-inset-top))] flex items-center justify-between">
        <button type="button" onClick={onClose} aria-label={t('scanner.close')} className={ROUND_BUTTON}>
          <Icon name="close" />
        </button>
        <span className="font-bold text-[15px]">{t('scanner.shortTitle')}</span>
        {torchSupported && cameraState === 'scanning' ? (
          <button type="button" onClick={toggleTorch} aria-pressed={torchOn} aria-label={t('scanner.torch')} className={ROUND_BUTTON}>
            <Icon name={torchOn ? 'flashlight_off' : 'flashlight_on'} />
          </button>
        ) : (
          <span className="w-11" />
        )}
      </div>

      {searching && !manualOpen && (zoomRange || showTypeCode) && (
        <div className="absolute inset-x-0 bottom-[max(2.5rem,env(safe-area-inset-bottom))] flex justify-center animate-fade-in">
          <div className={`flex items-center gap-1.5 p-1.5 rounded-full ${GLASS}`}>
            {zoomRange && (
              <>
                <ZoomButton label="scanner.zoomOut" zoom={clampZoom(zoomRange, DEFAULT_ZOOM)} pressed={!closeUp} onSelect={chooseNormalZoom} />
                <ZoomButton label="scanner.zoomIn" zoom={clampZoom(zoomRange, CLOSE_UP_ZOOM)} pressed={closeUp} onSelect={chooseCloseUpZoom} />
              </>
            )}
            {showTypeCode && (
              <button type="button" onClick={() => setManualOpen(true)} className="h-11 px-3.5 rounded-full flex items-center gap-2 text-[15px] font-bold text-white">
                <Icon name="keyboard" />
                {t('scanner.typeCode')}
              </button>
            )}
          </div>
        </div>
      )}

      {failure && phase.kind === 'scanning' && !manualOpen && (
        <div className="absolute inset-x-0 bottom-0 px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] flex flex-col gap-3.5">
          <button type="button" onClick={() => setManualOpen(true)} className={`${SHEET_BUTTON} bg-white text-black`}>
            {t('scanner.typeCode')}
          </button>
          <button type="button" onClick={retryCamera} className={`${SHEET_BUTTON} bg-white/15 text-white`}>
            {t('scanner.retry')}
          </button>
        </div>
      )}

      {manualOpen && (
        <Sheet>
          <form onSubmit={submitManualCode} className="flex flex-col gap-3.5">
            <label htmlFor="manual-bar-code" className="text-xs font-bold text-on-surface-variant pl-1 uppercase tracking-widest">
              {t('scanner.manualLabel')}
            </label>
            <TextField
              id="manual-bar-code"
              inputMode="numeric"
              autoFocus
              value={manualCode}
              onChange={event => {
                setManualCode(event.target.value);
                setManualError(false);
              }}
              aria-invalid={manualError}
              className="w-full h-12 bg-surface-container rounded-2xl px-4 outline-hidden border-[1.5px] border-transparent focus:border-primary text-on-surface font-bold text-base tabular-nums"
              placeholder="5900000000000"
            />
            {manualError && <p className="m-0 text-xs font-medium text-error pl-1">{t('nutrition.invalid-bar-code')}</p>}
            <button type="submit" className={PRIMARY_BUTTON}>
              {t('scanner.search')}
            </button>
            <button type="button" onClick={() => setManualOpen(false)} className={TONAL_BUTTON}>
              {t('scanner.cancel')}
            </button>
          </form>
        </Sheet>
      )}

      {phase.kind === 'lookingUp' && (
        <Sheet>
          <div role="status" className="flex items-center gap-3">
            <span aria-hidden="true" className="w-6 h-6 rounded-full border-[3px] border-surface-container-highest border-t-primary animate-spin" />
            <div>
              <p className="m-0 font-headline font-bold text-[17px]">{t('scanner.lookingUp')}</p>
              <p className="m-0 text-[13px] font-semibold tabular-nums text-on-surface-variant">{phase.code}</p>
            </div>
          </div>
          <button type="button" onClick={scanAgain} className={TONAL_BUTTON}>
            {t('scanner.cancel')}
          </button>
        </Sheet>
      )}

      {phase.kind === 'unknown' && (
        <Sheet>
          <h2 className="m-0 font-headline font-bold text-xl text-on-surface">{t('scanner.unknownTitle')}</h2>
          <p className="m-0 text-sm leading-5 text-on-surface-variant">{t('scanner.unknownBody', { code: phase.code })}</p>
          {onAddProduct && (
            <button type="button" onClick={() => onAddProduct(phase.code)} className={PRIMARY_BUTTON}>
              {t('scanner.addProduct')}
            </button>
          )}
          <button type="button" onClick={scanAgain} className={TONAL_BUTTON}>
            {t('scanner.scanAgain')}
          </button>
        </Sheet>
      )}

      {phase.kind === 'failed' && (
        <Sheet>
          <h2 className="m-0 font-headline font-bold text-xl text-on-surface">{t('scanner.lookupFailedTitle')}</h2>
          <p className="m-0 text-sm leading-5 text-on-surface-variant">{t('scanner.lookupFailed')}</p>
          <button type="button" onClick={() => handleCode(phase.code)} className={PRIMARY_BUTTON}>
            {t('scanner.retry')}
          </button>
          <button type="button" onClick={scanAgain} className={TONAL_BUTTON}>
            {t('scanner.scanAgain')}
          </button>
        </Sheet>
      )}
    </div>
  );
}
