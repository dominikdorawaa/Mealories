import { describe, expect, it, vi } from 'vitest';
import { bandInFrame, createFrameGrabber, previewPointToFrame } from './barcodeFrames';

function fakeCanvas(context: unknown = { drawImage: vi.fn() }) {
  return { width: 0, height: 0, getContext: vi.fn(() => context) } as unknown as HTMLCanvasElement & {
    getContext: ReturnType<typeof vi.fn>;
  };
}

function fakeVideo(videoWidth: number, videoHeight: number) {
  return { videoWidth, videoHeight } as HTMLVideoElement;
}

const band = { x: 72, y: 853, width: 1296, height: 648 };

describe('previewPointToFrame', () => {
  it('maps a tap on the cropped preview to a point on the camera frame', () => {
    const view = { width: 300, height: 300 };
    const frame = { width: 2560, height: 1440 };

    expect(previewPointToFrame({ x: 150, y: 150 }, view, frame)).toEqual({ x: 0.5, y: 0.5 });
    const corner = previewPointToFrame({ x: 0, y: 0 }, view, frame);
    expect(corner.x).toBeCloseTo(0.21875);
    expect(corner.y).toBe(0);
    expect(previewPointToFrame({ x: 300, y: 400 }, view, frame).y).toBe(1);
    expect(previewPointToFrame({ x: -1000, y: 0 }, { width: 100, height: 300 }, { width: 300, height: 300 }).x).toBe(0);
    expect(previewPointToFrame({ x: 10, y: 10 }, view, { width: 0, height: 0 })).toEqual({ x: 0.5, y: 0.5 });
  });
});

describe('bandInFrame', () => {
  it('finds the part of a portrait camera frame behind the band on a full screen preview', () => {
    const rect = bandInFrame({ left: 24, top: 262, width: 312, height: 156 }, { width: 360, height: 760 }, { width: 1440, height: 2560 });

    expect(rect?.x).toBeCloseTo(194.5, 0);
    expect(rect?.y).toBeCloseTo(882.5, 0);
    expect(rect?.width).toBeCloseTo(1050.9, 0);
    expect(rect?.height).toBeCloseTo(525.5, 0);
  });

  it('keeps the band inside the frame when it reaches past the visible picture', () => {
    expect(bandInFrame({ left: -50, top: 0, width: 500, height: 100 }, { width: 400, height: 400 }, { width: 400, height: 400 })).toEqual({
      x: 0,
      y: 0,
      width: 400,
      height: 100,
    });
  });

  it('gives nothing before the preview or the camera has a size', () => {
    const box = { left: 0, top: 0, width: 100, height: 50 };
    expect(bandInFrame(box, { width: 0, height: 0 }, { width: 640, height: 480 })).toBeNull();
    expect(bandInFrame(box, { width: 360, height: 760 }, { width: 0, height: 0 })).toBeNull();
    expect(bandInFrame({ ...box, width: 0 }, { width: 360, height: 760 }, { width: 640, height: 480 })).toBeNull();
  });
});

describe('createFrameGrabber', () => {
  it('draws every pixel of the band and reuses one canvas', () => {
    const context = { drawImage: vi.fn() };
    const createCanvas = vi.fn(() => fakeCanvas(context));
    const grab = createFrameGrabber(createCanvas);
    const video = fakeVideo(1440, 2560);

    const first = grab(video, band);
    const second = grab(video, { ...band, width: 1295.6, height: 648.4 });

    expect(second).toBe(first);
    expect(createCanvas).toHaveBeenCalledTimes(1);
    expect(second).toMatchObject({ width: 1296, height: 648 });
    expect(context.drawImage).toHaveBeenCalledWith(video, 72, 853, 1296, 648, 0, 0, 1296, 648);
  });

  it('gives nothing before the video has a frame or when drawing is unavailable', () => {
    expect(createFrameGrabber(() => fakeCanvas())(fakeVideo(0, 0), band)).toBeNull();
    expect(createFrameGrabber(() => fakeCanvas(null))(fakeVideo(640, 480), band)).toBeNull();
  });

  it('creates real canvases by default', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    expect(createFrameGrabber()(fakeVideo(640, 480), band)).toBeNull();
    expect(HTMLCanvasElement.prototype.getContext).toHaveBeenCalledWith('2d', { willReadFrequently: true });
  });
});
