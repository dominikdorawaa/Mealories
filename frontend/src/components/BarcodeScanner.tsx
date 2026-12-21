import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { t, type MessageKey } from '../i18n';
import { useCloseOnBack } from '../lib/backNavigation';
import { isValidBarCode } from '../lib/nutritionCheck';
import { normalizeBarCode } from '../lib/barcodeLookup';
import { CLOSE_UP_ZOOM, DEFAULT_ZOOM, clampZoom, setTorch, setZoom } from '../lib/barcodeCamera';
import { useBarcodeCamera, type CameraFailure, type CameraStatus } from '../lib/useBarcodeCamera';
import { useTapToFocus } from '../lib/useTapToFocus';
import { TextField } from './TextField';

export type ScanOutcome = { open: () => void } | 'unknown';

interface BarcodeScannerProps {
  onDetected: (barCode: string) => ScanOutcome | Promise<ScanOutcome>;
  onAddProduct?: (barCode: string) => void;
  onClose: () => void;
}

type Lookup = { kind: 'lookingUp' | 'unknown' | 'failed'; code: string };

type Screen =
  | { kind: 'starting' | 'searching' | 'manual' }
  | { kind: 'cameraFailed'; failure: CameraFailure }
  | Lookup;

export const MANUAL_ENTRY_DELAY_MS = 8000;

const CAMERA_FAILURES: Record<CameraFailure, { title: MessageKey; body: MessageKey }> = {
  denied: { title: 'scanner.permissionDeniedTitle', body: 'scanner.permissionDenied' },
  unavailable: { title: 'scanner.noCameraTitle', body: 'scanner.noCamera' },
  engineFailed: { title: 'scanner.engineFailedTitle', body: 'scanner.engineFailed' },
};

const GLASS = 'bg-black/55 backdrop-blur-md text-white';
const ROUND_BUTTON = `w-11 h-11 rounded-full flex items-center justify-center active:scale-90 transition-transform ${GLASS}`;
const SHEET_BUTTON = 'h-12 w-full rounded-full font-bold text-[15px] flex items-center justify-center gap-2 active:scale-[0.98] transition-transform';
const PRIMARY_BUTTON = `${SHEET_BUTTON} bg-primary text-on-primary`;
const TONAL_BUTTON = `${SHEET_BUTTON} bg-surface-container-high text-on-surface`;

function screenOf(status: CameraStatus, lookup: Lookup | null, manualOpen: boolean): Screen {
  if (manualOpen) return { kind: 'manual' };
  if (lookup) return lookup;
  if (status === 'starting') return { kind: 'starting' };
  if (status === 'scanning') return { kind: 'searching' };
  return { kind: 'cameraFailed', failure: status };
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

interface ResultSheetProps {
  title: string;
  body: string;
  action?: { label: string; onClick: () => void };
  onScanAgain: () => void;
}

function ResultSheet({ title, body, action, onScanAgain }: ResultSheetProps) {
  return (
    <Sheet>
      <h2 className="m-0 font-headline font-bold text-xl text-on-surface">{title}</h2>
      <p className="m-0 text-sm leading-5 text-on-surface-variant">{body}</p>
      {action && (
        <button type="button" onClick={action.onClick} className={PRIMARY_BUTTON}>
          {action.label}
        </button>
      )}
      <button type="button" onClick={onScanAgain} className={TONAL_BUTTON}>
        {t('scanner.scanAgain')}
      </button>
    </Sheet>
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
  const lookupRequest = useRef(0);
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [closeUp, setCloseUp] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [manualError, setManualError] = useState(false);
  useCloseOnBack(manualOpen, () => setManualOpen(false));

  const lookUp = (code: string) => {
    navigator.vibrate?.(40);
    const request = ++lookupRequest.current;
    const settle = (outcome: ScanOutcome) => {
      if (request !== lookupRequest.current) return;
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
      if (request === lookupRequest.current) setLookup({ kind: 'failed', code });
    });
  };

  const camera = useBarcodeCamera(videoRef, bandRef, lookUp);
  const { tuning, track } = camera;
  const screen = screenOf(camera.status, lookup, manualOpen);
  const focus = useTapToFocus(track, tuning.tapToFocus && screen.kind === 'searching');

  useEffect(
    () => () => {
      lookupRequest.current += 1;
    },
    [],
  );

  useEffect(() => {
    if (screen.kind !== 'searching' || stuck) return;
    const timer = setTimeout(() => setStuck(true), MANUAL_ENTRY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [screen.kind, stuck]);

  const scanAgain = () => {
    lookupRequest.current += 1;
    setLookup(null);
    camera.resume();
  };

  const toggleTorch = async () => {
    if (track && (await setTorch(track, !torchOn))) setTorchOn(!torchOn);
  };

  const chooseZoom = async (wantCloseUp: boolean) => {
    if (!track || !tuning.zoom || wantCloseUp === closeUp) return;
    if (await setZoom(track, clampZoom(tuning.zoom, wantCloseUp ? CLOSE_UP_ZOOM : DEFAULT_ZOOM))) setCloseUp(wantCloseUp);
  };

  const submitManualCode = (event: FormEvent) => {
    event.preventDefault();
    const code = normalizeBarCode(manualCode);
    if (!isValidBarCode(code)) {
      setManualError(true);
      return;
    }
    setManualOpen(false);
    camera.pause();
    lookUp(code);
  };

  const cameraFailure = camera.status === 'starting' || camera.status === 'scanning' ? null : CAMERA_FAILURES[camera.status];
  const lineColor =
    screen.kind === 'lookingUp'
      ? 'bg-emerald-300 shadow-[0_0_6px_rgb(110_231_183)]'
      : screen.kind === 'searching'
        ? 'bg-white shadow-[0_0_6px_white] animate-scan-blink'
        : 'bg-white/40';
  const hint = stuck ? (tuning.tapToFocus ? 'scanner.stuckHintTapToFocus' : 'scanner.stuckHint') : tuning.tapToFocus ? 'scanner.aimHintTapToFocus' : 'scanner.aimHint';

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
        onClick={focus.focusOnTap}
        className="absolute inset-0 w-full h-full object-cover"
        muted
        playsInline
        autoPlay
      />

      {!cameraFailure && (
        <div
          ref={bandRef}
          data-testid="scanner-band"
          className="pointer-events-none absolute inset-x-6 top-[45%] -translate-y-1/2 h-39 rounded-[20px] shadow-[0_0_0_100vmax_rgba(0,0,0,0.82)]"
        >
          <div className={`absolute inset-x-5 top-1/2 h-[1.5px] rounded-full ${lineColor}`} />
        </div>
      )}

      {focus.ring && (
        <div
          key={`${focus.ring.x}:${focus.ring.y}`}
          data-testid="scanner-focus-ring"
          aria-hidden="true"
          style={{ left: `${focus.ring.x}px`, top: `${focus.ring.y}px` }}
          className="pointer-events-none absolute w-16 h-16 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white animate-fade-in"
        />
      )}

      {cameraFailure && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3.5 px-8 pb-24 text-center">
          <div className="w-20 h-20 rounded-full bg-white/10 flex items-center justify-center">
            <span aria-hidden="true" className="material-symbols-outlined text-[40px]">no_photography</span>
          </div>
          <h2 className="m-0 font-headline font-bold text-xl text-white">{t(cameraFailure.title)}</h2>
          <p className="m-0 text-sm leading-5 text-white/75">{t(cameraFailure.body)}</p>
        </div>
      )}

      <div className="absolute inset-x-4 top-[max(1rem,env(safe-area-inset-top))] flex items-center justify-between">
        <button type="button" onClick={onClose} aria-label={t('scanner.close')} className={ROUND_BUTTON}>
          <Icon name="close" />
        </button>
        <span className="font-bold text-[15px]">{t('scanner.shortTitle')}</span>
        {tuning.torchSupported && camera.status === 'scanning' ? (
          <button type="button" onClick={toggleTorch} aria-pressed={torchOn} aria-label={t('scanner.torch')} className={ROUND_BUTTON}>
            <Icon name={torchOn ? 'flashlight_off' : 'flashlight_on'} />
          </button>
        ) : (
          <span className="w-11" />
        )}
      </div>

      {screen.kind === 'starting' && (
        <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm font-medium text-white/80">{t('scanner.starting')}</p>
      )}

      {screen.kind === 'searching' && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-[calc(45%+5.75rem)] flex justify-center px-10">
            <p className={`px-3.5 py-2 rounded-2xl text-center text-[13px] font-medium ${GLASS}`}>{t(hint)}</p>
          </div>
          {(tuning.zoom || stuck) && (
            <div className="absolute inset-x-0 bottom-[max(2.5rem,env(safe-area-inset-bottom))] flex justify-center animate-fade-in">
              <div className={`flex items-center gap-1.5 p-1.5 rounded-full ${GLASS}`}>
                {tuning.zoom && (
                  <>
                    <ZoomButton label="scanner.zoomOut" zoom={clampZoom(tuning.zoom, DEFAULT_ZOOM)} pressed={!closeUp} onSelect={() => chooseZoom(false)} />
                    <ZoomButton label="scanner.zoomIn" zoom={clampZoom(tuning.zoom, CLOSE_UP_ZOOM)} pressed={closeUp} onSelect={() => chooseZoom(true)} />
                  </>
                )}
                {stuck && (
                  <button type="button" onClick={() => setManualOpen(true)} className="h-11 px-3.5 rounded-full flex items-center gap-2 text-[15px] font-bold text-white">
                    <Icon name="keyboard" />
                    {t('scanner.typeCode')}
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {screen.kind === 'cameraFailed' && (
        <div className="absolute inset-x-0 bottom-0 px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] flex flex-col gap-3.5">
          <button type="button" onClick={() => setManualOpen(true)} className={`${SHEET_BUTTON} bg-white text-black`}>
            {t('scanner.typeCode')}
          </button>
          <button type="button" onClick={camera.retry} className={`${SHEET_BUTTON} bg-white/15 text-white`}>
            {t('scanner.retry')}
          </button>
        </div>
      )}

      {screen.kind === 'manual' && (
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

      {screen.kind === 'lookingUp' && (
        <Sheet>
          <div role="status" className="flex items-center gap-3">
            <span aria-hidden="true" className="w-6 h-6 rounded-full border-[3px] border-surface-container-highest border-t-primary animate-spin" />
            <div>
              <p className="m-0 font-headline font-bold text-[17px]">{t('scanner.lookingUp')}</p>
              <p className="m-0 text-[13px] font-semibold tabular-nums text-on-surface-variant">{screen.code}</p>
            </div>
          </div>
          <button type="button" onClick={scanAgain} className={TONAL_BUTTON}>
            {t('scanner.cancel')}
          </button>
        </Sheet>
      )}

      {screen.kind === 'unknown' && (
        <ResultSheet
          title={t('scanner.unknownTitle')}
          body={t('scanner.unknownBody', { code: screen.code })}
          action={onAddProduct && { label: t('scanner.addProduct'), onClick: () => onAddProduct(screen.code) }}
          onScanAgain={scanAgain}
        />
      )}

      {screen.kind === 'failed' && (
        <ResultSheet
          title={t('scanner.lookupFailedTitle')}
          body={t('scanner.lookupFailed')}
          action={{ label: t('scanner.retry'), onClick: () => lookUp(screen.code) }}
          onScanAgain={scanAgain}
        />
      )}
    </div>
  );
}
