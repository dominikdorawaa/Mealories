import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SCAN_FORMATS,
  ZXING_FORMATS,
  createBarcodeReader,
  createReadConfirmer,
  createRoundRobinReader,
} from './barcodeDetection';
import type { FrameGrabber, FrameRect } from './barcodeFrames';

const mocks = vi.hoisted(() => ({
  prepare: vi.fn().mockResolvedValue(undefined),
  read: vi.fn(),
}));

vi.mock('zxing-wasm/reader', () => ({
  prepareZXingModule: mocks.prepare,
  readBarcodes: mocks.read,
}));

vi.mock('zxing-wasm/reader/zxing_reader.wasm?url', () => ({ default: '/assets/zxing_reader.wasm' }));

const video = {} as HTMLVideoElement;
const band: FrameRect = { x: 10, y: 20, width: 300, height: 150 };
const pixels = { width: 4, height: 2 };

function fakeFrame(context: unknown = { getImageData: () => pixels }) {
  return { width: 4, height: 2, getContext: () => context } as unknown as HTMLCanvasElement;
}

function fakeGrabber() {
  return vi.fn<FrameGrabber>(() => fakeFrame());
}

function stubNativeDetector(supported: string[] | Error, detect = vi.fn().mockResolvedValue([])) {
  const created: unknown[] = [];
  const Native = class {
    constructor(options: unknown) {
      created.push(options);
    }
    detect = detect;
    static getSupportedFormats = () => (supported instanceof Error ? Promise.reject(supported) : Promise.resolve(supported));
  };
  vi.stubGlobal('BarcodeDetector', Native);
  return { created, detect };
}

afterEach(() => {
  vi.unstubAllGlobals();
  mocks.prepare.mockReset().mockResolvedValue(undefined);
  mocks.read.mockReset();
});

describe('createBarcodeReader', () => {
  it('reads only the band with the built in detector', async () => {
    const { created, detect } = stubNativeDetector(['qr_code', ...SCAN_FORMATS], vi.fn().mockResolvedValue([{ rawValue: '96385074' }]));
    mocks.prepare.mockReturnValue(new Promise(() => {}));
    const grab = fakeGrabber();

    const reader = await createBarcodeReader(grab);

    expect(created).toEqual([{ formats: SCAN_FORMATS }]);
    expect(await reader.detect(video, band)).toEqual([{ rawValue: '96385074' }]);
    expect(grab).toHaveBeenCalledWith(video, band);
    expect(detect).toHaveBeenCalledTimes(1);
  });

  it('takes turns with the bundled reader once it loads next to the built in detector', async () => {
    const { detect } = stubNativeDetector(SCAN_FORMATS);
    mocks.read.mockResolvedValue([{ isValid: true, text: '5900820000318' }]);

    const reader = await createBarcodeReader(fakeGrabber());
    await vi.waitFor(async () => {
      await reader.detect(video, band);
      expect(mocks.read).toHaveBeenCalled();
    });
    detect.mockClear();
    mocks.read.mockClear();

    for (let i = 0; i < 4; i++) await reader.detect(video, band);

    expect(detect).toHaveBeenCalledTimes(2);
    expect(mocks.read).toHaveBeenCalledTimes(2);
    expect(mocks.read.mock.calls[0][1]).toMatchObject({ formats: ZXING_FORMATS, tryHarder: true, tryRotate: false });
  });

  it('keeps the built in detector working when the bundled reader fails to load', async () => {
    const { detect } = stubNativeDetector(SCAN_FORMATS);
    mocks.prepare.mockRejectedValue(new Error('offline'));

    const reader = await createBarcodeReader(fakeGrabber());
    await new Promise(resolve => setTimeout(resolve, 0));
    for (let i = 0; i < 3; i++) await reader.detect(video, band);

    expect(detect).toHaveBeenCalledTimes(3);
    expect(mocks.read).not.toHaveBeenCalled();
  });

  it('uses only the bundled reader when the built in one is missing or incomplete', async () => {
    mocks.read.mockResolvedValue([]);
    for (const setup of [() => undefined, () => stubNativeDetector(['qr_code']), () => stubNativeDetector(new Error('not supported'))]) {
      setup();
      mocks.read.mockClear();
      const reader = await createBarcodeReader(fakeGrabber());

      await reader.detect(video, band);
      await reader.detect(video, band);

      expect(mocks.read).toHaveBeenCalledTimes(2);
      vi.unstubAllGlobals();
    }
  });

  it('switches thresholding methods, never turns the band and skips broken reads', async () => {
    mocks.read
      .mockResolvedValueOnce([{ isValid: false, text: '123' }, { isValid: true, text: '96385074' }])
      .mockResolvedValue([]);
    const reader = await createBarcodeReader(fakeGrabber());

    expect(await reader.detect(video, band)).toEqual([{ rawValue: '96385074' }]);
    await reader.detect(video, band);
    await reader.detect(video, band);

    const options = mocks.read.mock.calls.map(call => call[1]);
    expect(mocks.read.mock.calls[0][0]).toBe(pixels);
    expect(options.map(option => [option.tryRotate, option.binarizer])).toEqual([
      [false, 'LocalAverage'],
      [false, 'GlobalHistogram'],
      [false, 'LocalAverage'],
    ]);
    expect(options[0]).toMatchObject({ tryInvert: false, tryDownscale: true, maxNumberOfSymbols: 1 });
  });

  it('finds nothing when a frame has no pixels to read', async () => {
    const reader = await createBarcodeReader(() => fakeFrame(null));

    expect(await reader.detect(video, band)).toEqual([]);
    expect(mocks.read).not.toHaveBeenCalled();
  });

  it('loads the reader binary from the app instead of a CDN', async () => {
    await createBarcodeReader(fakeGrabber());

    const { overrides } = mocks.prepare.mock.calls[0][0];
    expect(overrides.locateFile('zxing_reader.wasm', 'https://cdn.example/')).toBe('/assets/zxing_reader.wasm');
    expect(overrides.locateFile('zxing_reader.js', 'https://cdn.example/')).toBe('https://cdn.example/zxing_reader.js');
  });
});

describe('createRoundRobinReader', () => {
  it('finds nothing while the video has no frame yet', async () => {
    const decode = vi.fn();
    const reader = createRoundRobinReader([{ decode }], () => null);

    expect(await reader.detect(video, band)).toEqual([]);
    expect(decode).not.toHaveBeenCalled();
  });
});

describe('createReadConfirmer', () => {
  it('accepts a code only after matching reads in a row', () => {
    const confirm = createReadConfirmer(2);

    expect(confirm('5900820000318')).toBeNull();
    expect(confirm(' 5900820000318 ')).toBe('5900820000318');
  });

  it('starts counting again when a different code shows up', () => {
    const confirm = createReadConfirmer(2);

    confirm('5900820000318');
    expect(confirm('5901234123457')).toBeNull();
    expect(confirm('5901234123457')).toBe('5901234123457');
  });

  it('ignores codes with a wrong check digit', () => {
    const confirm = createReadConfirmer(1);

    expect(confirm('5900820000319')).toBeNull();
    expect(confirm('96385074')).toBe('96385074');
  });
});
