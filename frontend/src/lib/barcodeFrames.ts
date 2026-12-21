export interface FrameRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PreviewBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PreviewPoint {
  x: number;
  y: number;
}

export interface FramePoint {
  x: number;
  y: number;
}

interface Size {
  width: number;
  height: number;
}

export function previewPointToFrame(tap: PreviewPoint, view: Size, frame: Size): FramePoint {
  if (!frame.width || !frame.height) return { x: 0.5, y: 0.5 };
  const scale = Math.max(view.width / frame.width, view.height / frame.height);
  const shown = { width: frame.width * scale, height: frame.height * scale };
  const toUnit = (value: number) => Math.max(0, Math.min(1, value));
  return {
    x: toUnit((tap.x - (view.width - shown.width) / 2) / shown.width),
    y: toUnit((tap.y - (view.height - shown.height) / 2) / shown.height),
  };
}

export function bandInFrame(band: PreviewBox, view: Size, frame: Size): FrameRect | null {
  if (!view.width || !view.height || !frame.width || !frame.height) return null;
  const start = previewPointToFrame({ x: band.left, y: band.top }, view, frame);
  const end = previewPointToFrame({ x: band.left + band.width, y: band.top + band.height }, view, frame);
  const rect = {
    x: start.x * frame.width,
    y: start.y * frame.height,
    width: (end.x - start.x) * frame.width,
    height: (end.y - start.y) * frame.height,
  };
  return rect.width >= 1 && rect.height >= 1 ? rect : null;
}

export type FrameGrabber = (video: HTMLVideoElement, band: FrameRect) => HTMLCanvasElement | null;

export function createFrameGrabber(createCanvas = () => document.createElement('canvas')): FrameGrabber {
  let canvas: HTMLCanvasElement | null = null;
  return (video, band) => {
    if (!video.videoWidth || !video.videoHeight) return null;
    canvas ??= createCanvas();
    const width = Math.round(band.width);
    const height = Math.round(band.height);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(video, band.x, band.y, band.width, band.height, 0, 0, width, height);
    return canvas;
  };
}
