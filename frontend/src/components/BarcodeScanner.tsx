import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { t, type MessageKey } from '../i18n';
import { useCloseOnBack } from '../lib/backNavigation';
import { useBarcodeCamera, type CameraFailure, type CameraStatus } from '../lib/useBarcodeCamera';
import { useScanLookup, type Lookup, type ScanOutcome } from '../lib/useScanLookup';
import { useTapToFocus } from '../lib/useTapToFocus';
import { GLASS, LookingUpSheet, ManualCodeBar, ResultSheet, SHEET_BUTTON } from './ScannerSheets';

export type { ScanOutcome } from '../lib/useScanLookup';

interface BarcodeScannerProps {
  onDetected: (barCode: string) => ScanOutcome | Promise<ScanOutcome>;
  onAddProduct?: (barCode: string) => void;
  onClose: () => void;
}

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

const HINTS: Record<'aim' | 'stuck', Record<'plain' | 'tapToFocus', MessageKey>> = {
  aim: { plain: 'scanner.aimHint', tapToFocus: 'scanner.aimHintTapToFocus' },
  stuck: { plain: 'scanner.stuckHint', tapToFocus: 'scanner.stuckHintTapToFocus' },
};

const SCAN_LINE: Partial<Record<Screen['kind'], string>> = {
  searching: 'bg-white shadow-[0_0_6px_white] animate-scan-blink',
  lookingUp: 'bg-primary shadow-[0_0_6px_var(--color-primary)]',
};

const ROUND_BUTTON = `w-11 h-11 rounded-full flex items-center justify-center active:scale-90 transition-transform ${GLASS}`;

function screenOf(status: CameraStatus, lookup: Lookup | null, manualOpen: boolean): Screen {
  if (manualOpen) return { kind: 'manual' };
  if (lookup) return lookup;
  if (status.kind === 'starting') return { kind: 'starting' };
  if (status.kind === 'scanning') return { kind: 'searching' };
  return { kind: 'cameraFailed', failure: status.failure };
}

function Icon({ name }: { name: string }) {
  return (
    <span aria-hidden="true" className="material-symbols-outlined text-[22px]">
      {name}
    </span>
  );
}

export function BarcodeScanner({ onDetected, onAddProduct, onClose }: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const bandRef = useRef<HTMLDivElement>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [stuck, setStuck] = useState(false);
  const { lookup, lookUp, reset } = useScanLookup(onDetected);
  const camera = useBarcodeCamera(videoRef, bandRef, lookUp);
  const screen = screenOf(camera.status, lookup, manualOpen);
  const focus = useTapToFocus(camera.track, camera.tapToFocus && screen.kind === 'searching');

  const scanAgain = () => {
    reset();
    setStuck(false);
    camera.resume();
  };

  const openManual = () => {
    camera.pause();
    setManualOpen(true);
  };

  const closeManual = () => {
    setManualOpen(false);
    camera.resume();
  };

  const submitManual = (code: string) => {
    setManualOpen(false);
    lookUp(code);
  };

  useCloseOnBack(lookup !== null, scanAgain);
  useCloseOnBack(manualOpen, closeManual);

  useEffect(() => {
    if (screen.kind !== 'searching' || stuck) return;
    const timer = setTimeout(() => setStuck(true), MANUAL_ENTRY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [screen.kind, stuck]);

  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    if (manualOpen) closeManual();
    else if (lookup) scanAgain();
    else onClose();
  };

  const cameraFailure = camera.status.kind === 'failed' ? CAMERA_FAILURES[camera.status.failure] : null;
  const hint = HINTS[stuck ? 'stuck' : 'aim'][camera.tapToFocus ? 'tapToFocus' : 'plain'];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('scanner.title')}
      data-scroll-lock
      onKeyDown={closeOnEscape}
      className="fixed inset-0 z-[250] overflow-hidden bg-black text-white select-none animate-fade-in"
    >
      <div className="absolute inset-x-0 top-0 h-lvh">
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
            className="dark pointer-events-none absolute inset-x-6 top-[45%] -translate-y-1/2 h-39 rounded-[20px] shadow-[0_0_0_100vmax_rgba(0,0,0,0.82)]"
          >
            <div className={`absolute inset-x-5 top-1/2 h-[1.5px] rounded-full ${SCAN_LINE[screen.kind] ?? 'bg-white/40'}`} />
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
      </div>

      <div className="absolute inset-x-4 top-[max(1rem,env(safe-area-inset-top))] flex items-center justify-between">
        <button type="button" onClick={onClose} aria-label={t('scanner.close')} className={ROUND_BUTTON}>
          <Icon name="close" />
        </button>
        <span className="font-bold text-[15px]">{t('scanner.shortTitle')}</span>
        {camera.torch.supported && camera.status.kind === 'scanning' ? (
          <button type="button" onClick={camera.torch.toggle} aria-pressed={camera.torch.on} aria-label={t('scanner.torch')} className={ROUND_BUTTON}>
            <Icon name={camera.torch.on ? 'flashlight_off' : 'flashlight_on'} />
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
          {(camera.zoom.levels.length > 0 || stuck) && (
            <div className="absolute inset-x-0 bottom-[max(2.5rem,env(safe-area-inset-bottom))] flex justify-center animate-fade-in">
              <div className={`flex items-center gap-1.5 p-1.5 rounded-full ${GLASS}`}>
                {camera.zoom.levels.length > 0 && (
                  <div role="group" aria-label={t('scanner.zoom')} className="flex items-center gap-1.5">
                    {camera.zoom.levels.map(level => (
                      <button
                        key={String(level.closeUp)}
                        type="button"
                        onClick={() => camera.zoom.choose(level)}
                        aria-pressed={camera.zoom.closeUp === level.closeUp}
                        className={`w-11 h-11 rounded-full text-sm font-bold ${camera.zoom.closeUp === level.closeUp ? 'bg-white text-black' : 'text-white'}`}
                      >
                        {`${level.value}x`}
                      </button>
                    ))}
                  </div>
                )}
                {stuck && (
                  <button type="button" onClick={openManual} className="h-11 px-3.5 rounded-full flex items-center gap-2 text-[15px] font-bold text-white">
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
          <button type="button" onClick={openManual} className={`${SHEET_BUTTON} bg-white text-black`}>
            {t('scanner.typeCode')}
          </button>
          <button type="button" onClick={camera.retry} className={`${SHEET_BUTTON} bg-white/15 text-white`}>
            {t('scanner.retry')}
          </button>
        </div>
      )}

      {screen.kind === 'manual' && <ManualCodeBar onSubmit={submitManual} onCancel={closeManual} />}

      <div aria-live="polite">
        {screen.kind === 'lookingUp' && <LookingUpSheet code={screen.code} onCancel={scanAgain} />}
      </div>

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
