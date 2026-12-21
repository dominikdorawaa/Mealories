import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CAMERA_CONSTRAINTS,
  PHOTO_SETTINGS_TIMEOUT_MS,
  clampZoom,
  focusAt,
  isCameraSupported,
  mainBackCameraId,
  openBarcodeCamera,
  resumeContinuousFocus,
  setTorch,
  setZoom,
  stopCamera,
  tuneBarcodeCamera,
} from './barcodeCamera';

function fakeTrack(capabilities?: object, applyConstraints = vi.fn().mockResolvedValue(undefined), deviceId = 'default') {
  return {
    getSettings: () => ({ deviceId }),
    getCapabilities: capabilities ? () => capabilities : undefined,
    applyConstraints,
    stop: vi.fn(),
  } as unknown as MediaStreamTrack & { applyConstraints: ReturnType<typeof vi.fn> };
}

afterEach(() => {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined });
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function fakeStream(deviceId: string) {
  const track = fakeTrack({}, undefined, deviceId);
  return { getVideoTracks: () => [track], getTracks: () => [track], track };
}

function camera(label: string, deviceId = label) {
  return { kind: 'videoinput', label, deviceId } as MediaDeviceInfo;
}

const S23_CAMERAS = [
  camera('camera2 1, facing front', 'front'),
  camera('camera2 3, facing front', 'front-wide'),
  camera('camera2 2, facing back', 'ultra-wide'),
  camera('camera2 0, facing back', 'main'),
  { kind: 'audioinput', label: 'camera2 9, facing back', deviceId: 'mic' } as MediaDeviceInfo,
];

function mockDevices(getUserMedia: ReturnType<typeof vi.fn>, enumerateDevices = vi.fn().mockResolvedValue(S23_CAMERAS)) {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia, enumerateDevices } });
}

function mockSupportedConstraints(supported: object | undefined) {
  const getSupportedConstraints = supported ? () => supported : undefined;
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getSupportedConstraints } });
}

describe('barcodeCamera', () => {
  it('opens the back camera in high resolution', async () => {
    const stream = fakeStream('main');
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    mockDevices(getUserMedia);

    expect(isCameraSupported()).toBe(true);
    await expect(openBarcodeCamera()).resolves.toBe(stream);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(getUserMedia).toHaveBeenCalledWith(CAMERA_CONSTRAINTS);
  });

  it('switches to the main back lens when the browser picks another one', async () => {
    const wide = fakeStream('ultra-wide');
    const main = fakeStream('main');
    const getUserMedia = vi.fn().mockResolvedValueOnce(wide).mockResolvedValueOnce(main);
    mockDevices(getUserMedia);

    await expect(openBarcodeCamera()).resolves.toBe(main);

    expect(wide.track.stop).toHaveBeenCalled();
    expect(getUserMedia).toHaveBeenLastCalledWith({
      audio: false,
      video: { deviceId: { exact: 'main' }, width: { ideal: 2560 }, height: { ideal: 1440 } },
    });
  });

  it('falls back to any back camera when the main lens cannot open', async () => {
    const wide = fakeStream('ultra-wide');
    const again = fakeStream('ultra-wide');
    const getUserMedia = vi.fn().mockResolvedValueOnce(wide).mockRejectedValueOnce(new Error('busy')).mockResolvedValueOnce(again);
    mockDevices(getUserMedia);

    await expect(openBarcodeCamera()).resolves.toBe(again);
    expect(getUserMedia).toHaveBeenLastCalledWith(CAMERA_CONSTRAINTS);
  });

  it('keeps the first camera when the lenses cannot be listed', async () => {
    const stream = fakeStream('ultra-wide');
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    mockDevices(getUserMedia, vi.fn().mockRejectedValue(new Error('no list')));

    await expect(openBarcodeCamera()).resolves.toBe(stream);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('finds the main back lens by the lowest Android camera number', () => {
    expect(mainBackCameraId(S23_CAMERAS)).toBe('main');
    expect(mainBackCameraId([camera('Back Camera'), camera('camera2 1, facing front')])).toBeNull();
    expect(mainBackCameraId([])).toBeNull();
  });

  it('offers tap to focus only when the browser takes focus points and the lens can focus', async () => {
    const autofocus = { focusMode: ['continuous', 'single-shot'] };

    mockSupportedConstraints({ pointsOfInterest: true });
    expect((await tuneBarcodeCamera(fakeTrack(autofocus))).tapToFocus).toBe(true);
    expect((await tuneBarcodeCamera(fakeTrack({ focusMode: ['single-shot'] }))).tapToFocus).toBe(true);
    expect((await tuneBarcodeCamera(fakeTrack({ focusMode: ['fixed'] }))).tapToFocus).toBe(false);

    mockSupportedConstraints({ focusMode: true });
    expect((await tuneBarcodeCamera(fakeTrack(autofocus))).tapToFocus).toBe(false);

    mockSupportedConstraints(undefined);
    expect((await tuneBarcodeCamera(fakeTrack(autofocus))).tapToFocus).toBe(false);
  });

  it('sets the focus point and the focus mode separately so one missing setting does not drop the other', async () => {
    const track = fakeTrack({ focusMode: ['continuous', 'single-shot'] });
    await expect(focusAt(track, { x: 0.3, y: 0.6 })).resolves.toBe(true);
    expect(track.applyConstraints.mock.calls).toEqual([
      [{ advanced: [{ pointsOfInterest: [{ x: 0.3, y: 0.6 }] }] }],
      [{ advanced: [{ focusMode: 'single-shot' }] }],
    ]);

    const continuousOnly = fakeTrack({ focusMode: ['continuous'] });
    await focusAt(continuousOnly, { x: 0.5, y: 0.5 });
    expect(continuousOnly.applyConstraints.mock.calls).toEqual([[{ advanced: [{ pointsOfInterest: [{ x: 0.5, y: 0.5 }] }] }]]);

    const failing = fakeTrack({ focusMode: ['single-shot'] }, vi.fn().mockRejectedValue(new Error('no focus')));
    await expect(focusAt(failing, { x: 0.5, y: 0.5 })).resolves.toBe(false);
    expect(failing.applyConstraints).toHaveBeenCalledTimes(1);
  });

  it('goes back to continuous focus only when the camera supports it', async () => {
    const track = fakeTrack({ focusMode: ['continuous', 'single-shot'] });
    await resumeContinuousFocus(track);
    expect(track.applyConstraints).toHaveBeenCalledWith({ advanced: [{ focusMode: 'continuous' }] });

    const fixed = fakeTrack({ focusMode: ['single-shot'] });
    await resumeContinuousFocus(fixed);
    expect(fixed.applyConstraints).not.toHaveBeenCalled();

    const failing = fakeTrack({ focusMode: ['continuous'] }, vi.fn().mockRejectedValue(new Error('no')));
    await expect(resumeContinuousFocus(failing)).resolves.toBeUndefined();
  });

  it('reports a browser without camera access', () => {
    expect(isCameraSupported()).toBe(false);
  });

  it('turns on continuous focus and starts without zoom when the camera can zoom', async () => {
    const track = fakeTrack({ focusMode: ['manual', 'continuous'], zoom: { min: 1, max: 8 }, torch: true });

    await expect(tuneBarcodeCamera(track)).resolves.toEqual({ torchSupported: true, zoom: { min: 1, max: 8 }, tapToFocus: false });

    expect(track.applyConstraints).toHaveBeenCalledWith({ advanced: [{ focusMode: 'continuous' }] });
    expect(track.applyConstraints).toHaveBeenCalledWith({ advanced: [{ zoom: 1 }] });
  });

  it('keeps the zoom within the camera range', async () => {
    const track = fakeTrack({ zoom: { min: 1.2, max: 1.5 } });

    await tuneBarcodeCamera(track);

    expect(track.applyConstraints).toHaveBeenCalledWith({ advanced: [{ zoom: 1.2 }] });
    expect(clampZoom({ min: 1, max: 1.5 }, 2)).toBe(1.5);
    expect(clampZoom({ min: 1, max: 8 }, 2)).toBe(2);
  });

  it('changes the zoom and reports failures', async () => {
    const track = fakeTrack({});
    await expect(setZoom(track, 2)).resolves.toBe(true);
    expect(track.applyConstraints).toHaveBeenCalledWith({ advanced: [{ zoom: 2 }] });

    const failing = fakeTrack({}, vi.fn().mockRejectedValue(new Error('no zoom')));
    await expect(setZoom(failing, 2)).resolves.toBe(false);
  });

  it('skips settings the camera does not support or rejects', async () => {
    const rejecting = fakeTrack({ focusMode: ['continuous'], zoom: { min: 1, max: 4 } }, vi.fn().mockRejectedValue(new Error('no')));
    await expect(tuneBarcodeCamera(rejecting)).resolves.toEqual({ torchSupported: false, zoom: { min: 1, max: 4 }, tapToFocus: false });
    expect(rejecting.applyConstraints).toHaveBeenCalledTimes(2);

    const plain = fakeTrack({ focusMode: ['manual'], zoom: { min: 1, max: 1 } });
    await tuneBarcodeCamera(plain);
    expect(plain.applyConstraints).not.toHaveBeenCalled();

    const old = fakeTrack();
    await expect(tuneBarcodeCamera(old)).resolves.toEqual({ torchSupported: false, zoom: null, tapToFocus: false });
  });

  it('waits for the photo settings before deciding the camera has no flashlight', async () => {
    let capabilities: object = { focusMode: ['continuous'] };
    const track = { ...fakeTrack(), getCapabilities: () => capabilities } as unknown as MediaStreamTrack;
    const getPhotoCapabilities = vi.fn(async () => {
      capabilities = { focusMode: ['continuous'], torch: true };
      return {};
    });
    vi.stubGlobal('ImageCapture', vi.fn(function () {
      return { getPhotoCapabilities };
    }));
    await expect(tuneBarcodeCamera(track)).resolves.toMatchObject({ torchSupported: true });

    getPhotoCapabilities.mockRejectedValue(new Error('busy'));
    await expect(tuneBarcodeCamera(fakeTrack({}))).resolves.toMatchObject({ torchSupported: false });
  });

  it('stops waiting for photo settings that never arrive', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('ImageCapture', vi.fn(function () {
      return { getPhotoCapabilities: () => new Promise(() => {}) };
    }));
    const tuning = tuneBarcodeCamera(fakeTrack({}));
    await vi.advanceTimersByTimeAsync(PHOTO_SETTINGS_TIMEOUT_MS);

    await expect(tuning).resolves.toMatchObject({ torchSupported: false });
  });

  it('switches the flashlight and reports failures', async () => {
    const track = fakeTrack({});
    await expect(setTorch(track, true)).resolves.toBe(true);
    expect(track.applyConstraints).toHaveBeenCalledWith({ advanced: [{ torch: true }] });

    const failing = fakeTrack({}, vi.fn().mockRejectedValue(new Error('no torch')));
    await expect(setTorch(failing, true)).resolves.toBe(false);

    const ignoring = { ...fakeTrack({}), getSettings: () => ({ torch: false }) } as unknown as MediaStreamTrack;
    await expect(setTorch(ignoring, true)).resolves.toBe(false);
  });

  it('stops every camera track', () => {
    const first = fakeTrack({});
    const second = fakeTrack({});

    stopCamera({ getTracks: () => [first, second] } as unknown as MediaStream);
    stopCamera(null);

    expect(first.stop).toHaveBeenCalled();
    expect(second.stop).toHaveBeenCalled();
  });
});
