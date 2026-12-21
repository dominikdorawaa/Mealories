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

export interface FramePoint {
  x: number;
  y: number;
}

interface Size {
  width: number;
  height: number;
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

export async function tuneBarcodeCamera(track: MediaStreamTrack): Promise<CameraTuning> {
  const capabilities = capabilitiesOf(track);
  const advanced: AdvancedConstraint[] = [];
  if (capabilities.focusMode?.includes('continuous')) advanced.push({ focusMode: 'continuous' });
  const zoom = capabilities.zoom && capabilities.zoom.max > capabilities.zoom.min ? capabilities.zoom : null;
  if (zoom) advanced.push({ zoom: clampZoom(zoom, DEFAULT_ZOOM) });
  for (const constraint of advanced) {
    try {
      await track.applyConstraints({ advanced: [constraint] });
    } catch {
      continue;
    }
  }
  return { torchSupported: capabilities.torch === true, zoom };
}

export function previewPointToFrame(tap: FramePoint, view: Size, frame: Size): FramePoint {
  if (!frame.width || !frame.height) return { x: 0.5, y: 0.5 };
  const scale = Math.max(view.width / frame.width, view.height / frame.height);
  const shown = { width: frame.width * scale, height: frame.height * scale };
  const toUnit = (value: number) => Math.max(0, Math.min(1, value));
  return {
    x: toUnit((tap.x - (view.width - shown.width) / 2) / shown.width),
    y: toUnit((tap.y - (view.height - shown.height) / 2) / shown.height),
  };
}

export async function focusAt(track: MediaStreamTrack, point: FramePoint): Promise<boolean> {
  const constraint: AdvancedConstraint = { pointsOfInterest: [point] };
  if (capabilitiesOf(track).focusMode?.includes('single-shot')) constraint.focusMode = 'single-shot';
  try {
    await track.applyConstraints({ advanced: [constraint] });
    return true;
  } catch {
    return false;
  }
}

export async function resumeContinuousFocus(track: MediaStreamTrack): Promise<void> {
  if (!capabilitiesOf(track).focusMode?.includes('continuous')) return;
  try {
    await track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as AdvancedConstraint] });
  } catch {
    return;
  }
}

export function clampZoom(range: ZoomRange, value: number): number {
  return Math.max(range.min, Math.min(range.max, value));
}

export async function setZoom(track: MediaStreamTrack, value: number): Promise<boolean> {
  try {
    await track.applyConstraints({ advanced: [{ zoom: value } as AdvancedConstraint] });
    return true;
  } catch {
    return false;
  }
}

export async function setTorch(track: MediaStreamTrack, enabled: boolean): Promise<boolean> {
  try {
    await track.applyConstraints({ advanced: [{ torch: enabled } as AdvancedConstraint] });
    return true;
  } catch {
    return false;
  }
}

export function stopCamera(stream: MediaStream | null) {
  stream?.getTracks().forEach(track => track.stop());
}
