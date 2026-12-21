import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../i18n';
import { BarcodeScanner, MANUAL_ENTRY_DELAY_MS, type ScanOutcome } from './BarcodeScanner';
import { SCAN_INTERVAL_MS } from '../lib/useBarcodeCamera';
import { FOCUS_RESUME_MS } from '../lib/useTapToFocus';

const mocks = vi.hoisted(() => ({
  supported: vi.fn(),
  open: vi.fn(),
  tune: vi.fn(),
  torch: vi.fn(),
  zoom: vi.fn(),
  stop: vi.fn(),
  createReader: vi.fn(),
  detect: vi.fn(),
  focus: vi.fn(),
  resumeFocus: vi.fn(),
  toFrame: vi.fn(),
  band: vi.fn(),
}));

vi.mock('../lib/barcodeCamera', () => ({
  isCameraSupported: mocks.supported,
  openBarcodeCamera: mocks.open,
  tuneBarcodeCamera: mocks.tune,
  setTorch: mocks.torch,
  setZoom: mocks.zoom,
  stopCamera: mocks.stop,
  focusAt: mocks.focus,
  resumeContinuousFocus: mocks.resumeFocus,
  DEFAULT_ZOOM: 1,
  CLOSE_UP_ZOOM: 2,
  clampZoom: (range: { min: number; max: number }, value: number) => Math.max(range.min, Math.min(range.max, value)),
}));

vi.mock('../lib/barcodeFrames', () => ({ bandInFrame: mocks.band, previewPointToFrame: mocks.toFrame }));

vi.mock('../lib/barcodeDetection', async importOriginal => {
  const original = await importOriginal<typeof import('../lib/barcodeDetection')>();
  return { ...original, createBarcodeReader: mocks.createReader };
});

const CODE = '5900820000318';
const OTHER_CODE = '5900820000325';
const WRONG_CHECK_DIGIT = '5900820000319';
const BAND = { x: 10, y: 20, width: 300, height: 150 };
const TAP_TO_FOCUS = { torchSupported: false, zoom: null, tapToFocus: true };
const track = { kind: 'video' };
const stream = { getVideoTracks: () => [track] };

function namedError(name: string) {
  const error = new Error(name);
  error.name = name;
  return error;
}

async function flush(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function renderScanner(onDetected: (code: string) => ScanOutcome | Promise<ScanOutcome> = vi.fn(() => ({ open: vi.fn() })), onAddProduct: ((code: string) => void) | undefined = vi.fn()) {
  const onClose = vi.fn();
  const view = render(<BarcodeScanner onDetected={onDetected} onAddProduct={onAddProduct} onClose={onClose} />);
  return { ...view, onDetected, onAddProduct, onClose };
}

function readCode(code = CODE) {
  mocks.detect.mockResolvedValueOnce([{ rawValue: code }]).mockResolvedValueOnce([{ rawValue: code }]);
}

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  let reject: (error: Error) => void = () => undefined;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function tapPreview(x: number, y: number) {
  const video = screen.getByTestId('scanner-preview');
  vi.spyOn(video, 'getBoundingClientRect').mockReturnValue({ left: 10, top: 20, width: 300, height: 300 } as DOMRect);
  Object.defineProperty(video, 'videoWidth', { configurable: true, value: 2560 });
  Object.defineProperty(video, 'videoHeight', { configurable: true, value: 1440 });
  fireEvent.click(video, { clientX: x, clientY: y });
}

const button = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vi.fn() });
  mocks.supported.mockReturnValue(true);
  mocks.open.mockResolvedValue(stream);
  mocks.tune.mockResolvedValue({ torchSupported: false, zoom: null, tapToFocus: false });
  mocks.torch.mockResolvedValue(true);
  mocks.zoom.mockResolvedValue(true);
  mocks.createReader.mockResolvedValue({ detect: mocks.detect });
  mocks.detect.mockResolvedValue([]);
  mocks.focus.mockResolvedValue(true);
  mocks.resumeFocus.mockResolvedValue(undefined);
  mocks.toFrame.mockReturnValue({ x: 0.25, y: 0.75 });
  mocks.band.mockReturnValue(BAND);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  Object.values(mocks).forEach(mock => mock.mockReset());
});

describe('BarcodeScanner reading', () => {
  it('reads only the band and reports a code after two matching reads', async () => {
    mocks.detect
      .mockResolvedValueOnce([{ rawValue: WRONG_CHECK_DIGIT }])
      .mockResolvedValueOnce([{ rawValue: CODE }])
      .mockResolvedValueOnce([{ rawValue: CODE }]);
    const { onDetected } = renderScanner();

    await flush();
    expect(screen.getByText(t('scanner.aimHint'))).toBeTruthy();
    await flush(SCAN_INTERVAL_MS * 3);

    expect(mocks.detect).toHaveBeenCalledWith(expect.any(HTMLVideoElement), BAND);
    expect(onDetected).toHaveBeenCalledTimes(1);
    expect(onDetected).toHaveBeenCalledWith(CODE);
    expect(navigator.vibrate).toHaveBeenCalledWith(40);
    expect(screen.queryByText(t('scanner.lookingUp'))).toBeNull();
  });

  it('opens a result that is known at once without showing the search', async () => {
    const open = vi.fn();
    readCode();
    renderScanner(() => ({ open }));
    await flush(SCAN_INTERVAL_MS * 2);

    expect(open).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(t('scanner.lookingUp'))).toBeNull();
  });

  it('waits until the band can be measured', async () => {
    mocks.band.mockReturnValue(null);
    renderScanner();
    await flush(SCAN_INTERVAL_MS * 3);

    expect(mocks.detect).not.toHaveBeenCalled();
    expect(mocks.band).toHaveBeenCalled();
  });

  it('keeps scanning when a frame cannot be read', async () => {
    mocks.detect.mockRejectedValueOnce(new Error('frame')).mockResolvedValueOnce([{ rawValue: CODE }]).mockResolvedValueOnce([{ rawValue: CODE }]);
    const { onDetected } = renderScanner();

    await flush(SCAN_INTERVAL_MS * 4);

    expect(onDetected).toHaveBeenCalledWith(CODE);
  });

  it('stops the camera and the scanning when closed', async () => {
    const { unmount } = renderScanner();
    await flush();
    unmount();
    const calls = mocks.detect.mock.calls.length;
    await flush(SCAN_INTERVAL_MS * 5);

    expect(mocks.stop).toHaveBeenCalledWith(stream);
    expect(mocks.detect.mock.calls.length).toBe(calls);
  });

  it('releases a camera that opens after the scanner was closed', async () => {
    let openCamera: (value: typeof stream) => void = () => undefined;
    mocks.open.mockReturnValue(new Promise(resolve => (openCamera = resolve)));
    const { unmount } = renderScanner();
    unmount();
    openCamera(stream);
    await flush();

    expect(mocks.stop).toHaveBeenCalledWith(stream);
    expect(mocks.tune).not.toHaveBeenCalled();
  });

  it('does not start scanning when closed while the reader loads', async () => {
    let loadReader: (value: unknown) => void = () => undefined;
    mocks.createReader.mockReturnValue(new Promise(resolve => (loadReader = resolve)));
    const { unmount } = renderScanner();
    await flush();
    unmount();
    loadReader({ detect: mocks.detect });
    await flush(SCAN_INTERVAL_MS * 2);

    expect(mocks.detect).not.toHaveBeenCalled();
  });
});

describe('BarcodeScanner camera problems', () => {
  it.each([
    ['NotAllowedError', 'scanner.permissionDeniedTitle', 'scanner.permissionDenied'],
    ['SecurityError', 'scanner.permissionDeniedTitle', 'scanner.permissionDenied'],
    ['NotFoundError', 'scanner.noCameraTitle', 'scanner.noCamera'],
  ] as const)('explains a %s', async (name, title, body) => {
    mocks.open.mockRejectedValue(namedError(name));
    renderScanner();
    await flush();

    expect(screen.getByRole('heading', { name: t(title) })).toBeTruthy();
    expect(screen.getByText(t(body))).toBeTruthy();
  });

  it('explains when the video cannot start or the browser has no camera', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new Error('play'));
    renderScanner();
    await flush();
    expect(screen.getByRole('heading', { name: t('scanner.noCameraTitle') })).toBeTruthy();
    cleanup();

    mocks.supported.mockReturnValue(false);
    mocks.open.mockClear();
    renderScanner();
    await flush();
    expect(mocks.open).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: t('scanner.noCameraTitle') })).toBeTruthy();
  });

  it('explains when the barcode reader cannot load', async () => {
    mocks.createReader.mockRejectedValue(new Error('wasm'));
    renderScanner();
    await flush();

    expect(screen.getByRole('heading', { name: t('scanner.engineFailedTitle') })).toBeTruthy();
  });

  it('opens the camera again on request', async () => {
    mocks.open.mockRejectedValueOnce(namedError('NotAllowedError'));
    renderScanner();
    await flush();

    fireEvent.click(button(t('scanner.retry')));
    expect(screen.getByText(t('scanner.starting'))).toBeTruthy();
    await flush();

    expect(mocks.open).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('heading', { name: t('scanner.permissionDeniedTitle') })).toBeNull();
    expect(screen.getByTestId('scanner-band')).toBeTruthy();
  });

  it('lets the user type the code at once when the camera fails', async () => {
    mocks.open.mockRejectedValue(namedError('NotAllowedError'));
    const { onDetected } = renderScanner();
    await flush();

    fireEvent.click(button(t('scanner.typeCode')));
    fireEvent.change(screen.getByLabelText(t('scanner.manualLabel')), { target: { value: CODE } });
    fireEvent.click(button(t('scanner.search')));

    expect(onDetected).toHaveBeenCalledWith(CODE);
  });
});

describe('BarcodeScanner typing the code', () => {
  it('offers typing the code only after a while without a read', async () => {
    renderScanner();
    await flush();
    expect(screen.queryByRole('button', { name: t('scanner.typeCode') })).toBeNull();

    await flush(MANUAL_ENTRY_DELAY_MS);

    expect(button(t('scanner.typeCode'))).toBeTruthy();
    expect(screen.getByText(t('scanner.stuckHint'))).toBeTruthy();
  });

  it('accepts a valid code typed by hand, rejects an invalid one and can be cancelled', async () => {
    const { onDetected } = renderScanner();
    await flush();
    await flush(MANUAL_ENTRY_DELAY_MS);
    fireEvent.click(button(t('scanner.typeCode')));
    const input = screen.getByLabelText(t('scanner.manualLabel'));
    expect(input.getAttribute('type')).toBe('search');

    expect(screen.queryByRole('button', { name: t('scanner.cancel') })).toBeNull();
    expect(button(t('scanner.search')).hasAttribute('disabled')).toBe(true);

    fireEvent.click(screen.getByTestId('scanner-manual-backdrop'));
    expect(screen.queryByLabelText(t('scanner.manualLabel'))).toBeNull();
    fireEvent.click(button(t('scanner.typeCode')));

    fireEvent.change(screen.getByLabelText(t('scanner.manualLabel')), { target: { value: '123' } });
    expect(button(t('scanner.search')).hasAttribute('disabled')).toBe(false);
    fireEvent.click(button(t('scanner.search')));
    expect(screen.getByText(t('nutrition.invalid-bar-code'))).toBeTruthy();
    expect(onDetected).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(t('scanner.manualLabel')), { target: { value: '5900 8200 0031 8' } });
    expect(screen.queryByText(t('nutrition.invalid-bar-code'))).toBeNull();
    fireEvent.click(button(t('scanner.search')));

    expect(onDetected).toHaveBeenCalledWith(CODE);
  });
});

describe('BarcodeScanner finding the product', () => {
  it('shows the search for the product and opens it when found', async () => {
    const lookup = deferred<ScanOutcome>();
    const open = vi.fn();
    readCode();
    renderScanner(() => lookup.promise);
    await flush(SCAN_INTERVAL_MS * 2);

    expect(screen.getByText(t('scanner.lookingUp'))).toBeTruthy();
    expect(screen.getByText(CODE)).toBeTruthy();
    expect(mocks.stop).not.toHaveBeenCalled();
    lookup.resolve({ open });
    await flush();

    expect(open).toHaveBeenCalledTimes(1);
  });

  it('offers adding an unknown code or scanning again', async () => {
    readCode();
    const { onAddProduct } = renderScanner(() => Promise.resolve<ScanOutcome>('unknown'));
    await flush(SCAN_INTERVAL_MS * 2);

    expect(screen.getByRole('heading', { name: t('scanner.unknownTitle') })).toBeTruthy();
    expect(screen.getByText(t('scanner.unknownBody', { code: CODE }))).toBeTruthy();
    fireEvent.click(button(t('scanner.addProduct')));
    expect(onAddProduct).toHaveBeenCalledWith(CODE);

    readCode(OTHER_CODE);
    fireEvent.click(button(t('scanner.scanAgain')));
    expect(screen.getByText(t('scanner.aimHint'))).toBeTruthy();
    await flush(SCAN_INTERVAL_MS * 3);

    expect(screen.getByText(t('scanner.unknownBody', { code: OTHER_CODE }))).toBeTruthy();
  });

  it('only offers scanning again when unknown codes cannot be added', async () => {
    readCode();
    render(<BarcodeScanner onDetected={() => Promise.resolve<ScanOutcome>('unknown')} onClose={vi.fn()} />);
    await flush(SCAN_INTERVAL_MS * 2);

    expect(screen.queryByRole('button', { name: t('scanner.addProduct') })).toBeNull();
    expect(button(t('scanner.scanAgain'))).toBeTruthy();
  });

  it('tells when the code could not be checked and checks it again', async () => {
    const onDetected = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce('unknown');
    readCode();
    renderScanner(onDetected);
    await flush(SCAN_INTERVAL_MS * 2);

    expect(screen.getByRole('heading', { name: t('scanner.lookupFailedTitle') })).toBeTruthy();
    fireEvent.click(button(t('scanner.retry')));
    await flush();

    expect(onDetected).toHaveBeenNthCalledWith(2, CODE);
    expect(screen.getByRole('heading', { name: t('scanner.unknownTitle') })).toBeTruthy();
  });

  it('ignores a search the user cancelled or left', async () => {
    const first = deferred<ScanOutcome>();
    const second = deferred<ScanOutcome>();
    const open = vi.fn();
    const onDetected = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    readCode();
    const { unmount } = renderScanner(onDetected);
    await flush(SCAN_INTERVAL_MS * 2);

    fireEvent.click(button(t('scanner.cancel')));
    first.resolve({ open });
    await flush();
    expect(open).not.toHaveBeenCalled();
    expect(screen.getByText(t('scanner.aimHint'))).toBeTruthy();

    readCode();
    await flush(SCAN_INTERVAL_MS * 2);
    unmount();
    second.reject(new Error('late'));
    await flush();

    expect(onDetected).toHaveBeenCalledTimes(2);
  });
});

describe('BarcodeScanner after a read', () => {
  it('waits the full delay again before offering to type the code after scanning again', async () => {
    renderScanner(() => Promise.resolve<ScanOutcome>('unknown'));
    await flush();
    await flush(MANUAL_ENTRY_DELAY_MS);
    expect(button(t('scanner.typeCode'))).toBeTruthy();

    readCode();
    await flush(SCAN_INTERVAL_MS * 3);
    fireEvent.click(button(t('scanner.scanAgain')));
    await flush();

    expect(screen.queryByRole('button', { name: t('scanner.typeCode') })).toBeNull();
    expect(screen.getByText(t('scanner.aimHint'))).toBeTruthy();
    await flush(MANUAL_ENTRY_DELAY_MS);
    expect(button(t('scanner.typeCode'))).toBeTruthy();
  });

  it('stops reading while the code is typed and reads again after cancelling', async () => {
    const { onDetected } = renderScanner();
    await flush();
    await flush(MANUAL_ENTRY_DELAY_MS);
    fireEvent.click(button(t('scanner.typeCode')));

    readCode();
    await flush(SCAN_INTERVAL_MS * 3);
    expect(onDetected).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('scanner-manual-backdrop'));
    await flush(SCAN_INTERVAL_MS * 3);
    expect(onDetected).toHaveBeenCalledWith(CODE);
  });

  it('moves focus to the result so it is read out', async () => {
    readCode();
    renderScanner(() => Promise.resolve<ScanOutcome>('unknown'));
    await flush(SCAN_INTERVAL_MS * 3);

    expect(document.activeElement).toBe(screen.getByRole('heading', { name: t('scanner.unknownTitle') }));
  });

  it('steps back with Escape: from typing, from a result, then out of the scanner', async () => {
    const { onClose } = renderScanner(() => Promise.resolve<ScanOutcome>('unknown'));
    await flush();
    await flush(MANUAL_ENTRY_DELAY_MS);
    const dialog = screen.getByRole('dialog');

    fireEvent.click(button(t('scanner.typeCode')));
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByLabelText(t('scanner.manualLabel'))).toBeNull();

    readCode();
    await flush(SCAN_INTERVAL_MS * 3);
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('heading', { name: t('scanner.unknownTitle') })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.keyDown(dialog, { key: 'Enter' });
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('BarcodeScanner controls', () => {
  it('closes with the close button', async () => {
    const { onClose } = renderScanner();
    await flush();

    fireEvent.click(button(t('scanner.close')));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('switches the flashlight when the camera has one and hides it otherwise', async () => {
    mocks.tune.mockResolvedValue({ torchSupported: true, zoom: null, tapToFocus: false });
    renderScanner();
    await flush();

    fireEvent.click(button(t('scanner.torch')));
    await flush();
    expect(mocks.torch).toHaveBeenCalledWith(track, true);
    expect(button(t('scanner.torch')).getAttribute('aria-pressed')).toBe('true');

    mocks.torch.mockResolvedValue(false);
    fireEvent.click(button(t('scanner.torch')));
    await flush();
    expect(button(t('scanner.torch')).getAttribute('aria-pressed')).toBe('true');
    cleanup();

    mocks.tune.mockResolvedValue({ torchSupported: false, zoom: null, tapToFocus: false });
    renderScanner();
    await flush();
    expect(screen.queryByRole('button', { name: t('scanner.torch') })).toBeNull();
  });

  it('switches between 1x and 2x within the camera range', async () => {
    mocks.tune.mockResolvedValue({ torchSupported: false, zoom: { min: 1, max: 1.5 }, tapToFocus: false });
    renderScanner();
    await flush();
    expect(screen.getByRole('group', { name: t('scanner.zoom') })).toBeTruthy();
    const closeUp = button('1.5x');
    const normal = button('1x');
    expect(normal.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(normal);
    fireEvent.click(closeUp);
    await flush();
    expect(mocks.zoom).toHaveBeenCalledTimes(1);
    expect(mocks.zoom).toHaveBeenCalledWith(track, 1.5);
    expect(closeUp.getAttribute('aria-pressed')).toBe('true');

    mocks.zoom.mockResolvedValue(false);
    fireEvent.click(normal);
    await flush();
    expect(closeUp.getAttribute('aria-pressed')).toBe('true');
  });

  it('hides the zoom when the camera cannot zoom', async () => {
    renderScanner();
    await flush();

    expect(screen.queryByRole('group', { name: t('scanner.zoom') })).toBeNull();
  });
});

describe('BarcodeScanner tap to focus', () => {
  it('focuses on the tapped spot and goes back to continuous focus later', async () => {
    mocks.tune.mockResolvedValue(TAP_TO_FOCUS);
    renderScanner();
    await flush();
    expect(screen.getByText(t('scanner.aimHintTapToFocus'))).toBeTruthy();

    tapPreview(160, 60);
    await flush();

    expect(mocks.toFrame).toHaveBeenCalledWith({ x: 150, y: 40 }, { width: 300, height: 300 }, { width: 2560, height: 1440 });
    expect(mocks.focus).toHaveBeenCalledWith(track, { x: 0.25, y: 0.75 });
    const ring = screen.getByTestId('scanner-focus-ring');
    expect(ring.style.left).toBe('150px');
    expect(ring.style.top).toBe('40px');

    tapPreview(60, 160);
    await flush(FOCUS_RESUME_MS - 1);
    expect(mocks.resumeFocus).not.toHaveBeenCalled();
    expect(screen.getByTestId('scanner-focus-ring').style.left).toBe('50px');
    await flush(1);

    expect(mocks.resumeFocus).toHaveBeenCalledWith(track);
    expect(screen.queryByTestId('scanner-focus-ring')).toBeNull();
  });

  it('mentions tapping in the hint for a stuck scan when focus works', async () => {
    mocks.tune.mockResolvedValue(TAP_TO_FOCUS);
    renderScanner();
    await flush();
    await flush(MANUAL_ENTRY_DELAY_MS);

    expect(screen.getByText(t('scanner.stuckHintTapToFocus'))).toBeTruthy();
  });

  it('shows no focus ring when the camera cannot focus on a spot', async () => {
    mocks.tune.mockResolvedValue(TAP_TO_FOCUS);
    mocks.focus.mockResolvedValue(false);
    renderScanner();
    await flush();

    tapPreview(160, 60);
    await flush();

    expect(mocks.focus).toHaveBeenCalled();
    expect(screen.queryByTestId('scanner-focus-ring')).toBeNull();
  });

  it('does not offer tap to focus when the camera or browser cannot do it', async () => {
    renderScanner();
    await flush();

    tapPreview(160, 60);
    await flush();

    expect(mocks.focus).not.toHaveBeenCalled();
  });

  it('ignores taps before the camera is ready', async () => {
    mocks.tune.mockResolvedValue(TAP_TO_FOCUS);
    mocks.createReader.mockReturnValue(new Promise(() => undefined));
    renderScanner();
    await flush();

    tapPreview(160, 60);
    await flush();

    expect(mocks.focus).not.toHaveBeenCalled();
  });

  it('stops waiting to resume focus once the scanner closes', async () => {
    mocks.tune.mockResolvedValue(TAP_TO_FOCUS);
    const { unmount } = renderScanner();
    await flush();

    tapPreview(160, 60);
    await flush();
    unmount();
    await flush(FOCUS_RESUME_MS);

    expect(mocks.resumeFocus).not.toHaveBeenCalled();
  });

  it('keeps the ring on the latest tap when an earlier focus finishes later', async () => {
    mocks.tune.mockResolvedValue(TAP_TO_FOCUS);
    const first = deferred<boolean>();
    mocks.focus.mockReturnValueOnce(first.promise).mockResolvedValueOnce(true);
    renderScanner();
    await flush();

    tapPreview(160, 60);
    tapPreview(60, 160);
    await flush();
    first.resolve(true);
    await flush();

    expect(screen.getByTestId('scanner-focus-ring').style.left).toBe('50px');
  });
});
