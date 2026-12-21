import type { FramePoint } from './barcodeFrames';

export const DEFAULT_ZOOM = 1;
export const CLOSE_UP_ZOOM = 2;

const RESOLUTION = { width: { ideal: 2560 }, height: { ideal: 1440 } };

export const CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  audio: false,
  video: { facingMode: { ideal: 'environment' }, ...RESOLUTION },
};

const ANDROID_BACK_CAMERA = /camera2 (\d+), facing back/;

interface CameraCapabilities {
  focusMode?: string[];
  zoom?: { min: number; max: number };
  torch?: boolean;
}

type AdvancedConstraint = MediaTrackConstraintSet & {
  focusMode?: string;
  zoom?: number;
  torch?: boolean;
  pointsOfInterest?: FramePoint[];
};

export interface ZoomRange {
  min: number;
  max: number;
}

export interface CameraTuning {
  torchSupported: boolean;
  zoom: ZoomRange | null;
  tapToFocus: boolean;
}

export function isCameraSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function';
}

export function mainBackCameraId(devices: MediaDeviceInfo[]): string | null {
  let best: { id: string; number: number } | null = null;
  for (const device of devices) {
    const match = device.kind === 'videoinput' ? ANDROID_BACK_CAMERA.exec(device.label) : null;
    if (!match) continue;
    const number = Number(match[1]);
    if (!best || number < best.number) best = { id: device.deviceId, number };
  }
  return best?.id ?? null;
}

async function listCameras(): Promise<MediaDeviceInfo[]> {
  try {
    return await navigator.mediaDevices.enumerateDevices();
  } catch {
    return [];
  }
}

export async function openBarcodeCamera(): Promise<MediaStream> {
  const stream = await navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS);
  const mainId = mainBackCameraId(await listCameras());
  if (!mainId || stream.getVideoTracks()[0]?.getSettings().deviceId === mainId) return stream;
  stopCamera(stream);
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: false, video: { deviceId: { exact: mainId }, ...RESOLUTION } });
  } catch {
    return navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS);
  }
}

function capabilitiesOf(track: MediaStreamTrack): CameraCapabilities {
  return typeof track.getCapabilities === 'function' ? (track.getCapabilities() as CameraCapabilities) : {};
}

async function applyAdvanced(track: MediaStreamTrack, constraint: AdvancedConstraint): Promise<boolean> {
  try {
    await track.applyConstraints({ advanced: [constraint] });
    return true;
  } catch {
    return false;
  }
}

function hasFocusMode(track: MediaStreamTrack, mode: string): boolean {
  return capabilitiesOf(track).focusMode?.includes(mode) === true;
}

function browserSupportsPointsOfInterest(): boolean {
  const supported = navigator.mediaDevices?.getSupportedConstraints?.() as Record<string, boolean> | undefined;
  return supported?.pointsOfInterest === true;
}

export const PHOTO_SETTINGS_TIMEOUT_MS = 1000;

type ImageCaptureConstructor = new (track: MediaStreamTrack) => { getPhotoCapabilities(): Promise<unknown> };

async function waitForPhotoSettings(track: MediaStreamTrack): Promise<void> {
  const ImageCapture = (globalThis as { ImageCapture?: ImageCaptureConstructor }).ImageCapture;
  if (!ImageCapture) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>(resolve => {
    timer = setTimeout(resolve, PHOTO_SETTINGS_TIMEOUT_MS);
  });
  try {
    await Promise.race([new ImageCapture(track).getPhotoCapabilities().catch(() => undefined), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function hasTorch(track: MediaStreamTrack, capabilities: CameraCapabilities): Promise<boolean> {
  if (capabilities.torch === true) return true;
  await waitForPhotoSettings(track);
  return capabilitiesOf(track).torch === true;
}

export async function tuneBarcodeCamera(track: MediaStreamTrack): Promise<CameraTuning> {
  const capabilities = capabilitiesOf(track);
  if (hasFocusMode(track, 'continuous')) await applyAdvanced(track, { focusMode: 'continuous' });
  const zoom = capabilities.zoom && capabilities.zoom.max > capabilities.zoom.min ? capabilities.zoom : null;
  if (zoom) await applyAdvanced(track, { zoom: clampZoom(zoom, DEFAULT_ZOOM) });
  const tapToFocus = browserSupportsPointsOfInterest() && (hasFocusMode(track, 'single-shot') || hasFocusMode(track, 'continuous'));
  const torchSupported = await hasTorch(track, capabilities);
  return { torchSupported, zoom, tapToFocus };
}

export async function focusAt(track: MediaStreamTrack, point: FramePoint): Promise<boolean> {
  if (!(await applyAdvanced(track, { pointsOfInterest: [point] }))) return false;
  if (hasFocusMode(track, 'single-shot')) await applyAdvanced(track, { focusMode: 'single-shot' });
  return true;
}

export async function resumeContinuousFocus(track: MediaStreamTrack): Promise<void> {
  if (hasFocusMode(track, 'continuous')) await applyAdvanced(track, { focusMode: 'continuous' });
}

export function clampZoom(range: ZoomRange, value: number): number {
  return Math.max(range.min, Math.min(range.max, value));
}

export function setZoom(track: MediaStreamTrack, value: number): Promise<boolean> {
  return applyAdvanced(track, { zoom: value });
}

export async function setTorch(track: MediaStreamTrack, enabled: boolean): Promise<boolean> {
  if (!(await applyAdvanced(track, { torch: enabled }))) return false;
  const { torch } = track.getSettings() as { torch?: boolean };
  return torch === undefined || torch === enabled;
}

export function stopCamera(stream: MediaStream | null) {
  stream?.getTracks().forEach(track => track.stop());
}
