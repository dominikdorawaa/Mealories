import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { t } from '../i18n';
import { ProductBarcodeScanner } from './ProductBarcodeScanner';

type Outcome = { open: () => void } | 'unknown';

const mocks = vi.hoisted(() => ({ find: vi.fn(), outcome: { current: null as Promise<Outcome> | null } }));

vi.mock('../lib/barcodeLookup', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/barcodeLookup')>()),
  findProductByBarCode: mocks.find,
}));

vi.mock('./LazyBarcodeScanner', () => ({
  LazyBarcodeScanner: ({ onDetected, onAddProduct, onClose }: { onDetected: (code: string) => Promise<Outcome>; onAddProduct: (code: string) => void; onClose: () => void }) => (
    <>
      <button onClick={() => (mocks.outcome.current = onDetected('5900820000318'))}>detect</button>
      <button onClick={() => onAddProduct('5900820000318')}>add</button>
      <button onClick={onClose}>close</button>
    </>
  ),
}));

const PRODUCT = { id: 'skyr', name: 'Skyr' };

function renderScanner() {
  const handlers = { onFound: vi.fn(), onCreate: vi.fn(), onClose: vi.fn() };
  render(<ProductBarcodeScanner {...handlers} />);
  return handlers;
}

async function detect() {
  fireEvent.click(screen.getByText('detect'));
  return mocks.outcome.current as Promise<Outcome>;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ProductBarcodeScanner', () => {
  it('closes the scanner and opens a product that is already saved', async () => {
    mocks.find.mockResolvedValue({ product: PRODUCT, prefill: null });
    const { onFound, onClose } = renderScanner();

    const outcome = await detect();
    expect(onFound).not.toHaveBeenCalled();
    (outcome as { open: () => void }).open();

    expect(mocks.find).toHaveBeenCalledWith('5900820000318');
    expect(onClose).toHaveBeenCalled();
    expect(onFound).toHaveBeenCalledWith(PRODUCT);
  });

  it('fills the new product form from Open Food Facts', async () => {
    const prefill = { name: 'Skyr naturalny', kcal: 64 };
    mocks.find.mockResolvedValue({ product: null, prefill });
    const { onCreate, onClose } = renderScanner();

    ((await detect()) as { open: () => void }).open();

    expect(onClose).toHaveBeenCalled();
    expect(onCreate).toHaveBeenCalledWith({ barCode: '5900820000318', prefill, message: t('scanner.foundToReview') });
  });

  it('leaves an unknown code to the scanner and adds it on request', async () => {
    mocks.find.mockResolvedValue({ product: null, prefill: null });
    const { onCreate, onClose } = renderScanner();

    await expect(detect()).resolves.toBe('unknown');
    expect(onCreate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('add'));

    expect(onClose).toHaveBeenCalled();
    expect(onCreate).toHaveBeenCalledWith({ barCode: '5900820000318', prefill: null });
  });

  it('lets the scanner report a failed lookup', async () => {
    mocks.find.mockRejectedValue(new Error('offline'));
    renderScanner();

    await expect(detect()).rejects.toThrow('offline');
  });
});
