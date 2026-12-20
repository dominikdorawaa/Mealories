import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IngredientPicker } from './IngredientPicker';

type Handlers = { onFound: (product: unknown) => void; onMissing: (prefill: null) => void; onError: () => void };

const mocks = vi.hoisted(() => ({ lookUp: vi.fn(), cancel: vi.fn() }));
const HAM = { id: 'ham', name: 'Ham' };

vi.mock('../lib/useBarcodeLookup', () => ({ useBarcodeLookup: () => ({ lookUp: mocks.lookUp, cancel: mocks.cancel, pending: false }) }));
vi.mock('./IngredientSearch', () => ({
  IngredientSearch: ({ onSelect, onAddProduct, onScan, onClose }: { onSelect: (product: unknown) => void; onAddProduct: (name: string) => void; onScan: () => void; onClose: () => void }) => (
    <>
      <button onClick={() => onSelect(HAM)}>select</button>
      <button onClick={() => onAddProduct('Own')}>new product</button>
      <button onClick={onScan}>scan</button>
      <button onClick={onClose}>close search</button>
    </>
  ),
}));
vi.mock('./IngredientAmountScreen', () => ({
  IngredientAmountScreen: ({ product, onSubmit, onBack }: { product: { name: string }; onSubmit: (quantity: unknown) => void; onBack: () => void }) => (
    <>
      <p>amount of {product.name}</p>
      <button onClick={() => onSubmit({ amount: 30, unit: 'g' })}>submit</button>
      <button onClick={onBack}>back</button>
    </>
  ),
}));
vi.mock('./NewProductSheet', () => ({
  NewProductSheet: ({ draft, onCreated, onClose }: { draft: { name?: string; barCode?: string }; onCreated: (product: unknown) => void; onClose: () => void }) => (
    <>
      <p>new {draft.name ?? draft.barCode}</p>
      <button onClick={() => onCreated(HAM)}>create</button>
      <button onClick={onClose}>cancel product</button>
    </>
  ),
}));
vi.mock('./LazyBarcodeScanner', () => ({
  LazyBarcodeScanner: ({ onDetected, onClose }: { onDetected: (code: string) => void; onClose: () => void }) => (
    <>
      <button onClick={() => onDetected('590')}>detect</button>
      <button onClick={onClose}>close scanner</button>
    </>
  ),
}));

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

function renderPicker() {
  const onPick = vi.fn();
  const onClose = vi.fn();
  render(<IngredientPicker onPick={onPick} onClose={onClose} />);
  return { onPick, onClose };
}

async function scan(): Promise<Handlers> {
  click('scan');
  click('detect');
  return mocks.lookUp.mock.calls[0][1];
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe('IngredientPicker', () => {
  it('returns the chosen product with its amount', () => {
    const { onPick, onClose } = renderPicker();
    click('select');
    click('back');
    expect(screen.queryByText('amount of Ham')).toBeNull();
    click('select');
    click('submit');

    expect(onPick).toHaveBeenCalledWith(HAM, { amount: 30, unit: 'g' });
    click('close search');
    expect(onClose).toHaveBeenCalled();
  });

  it('continues with a product that was just created', () => {
    renderPicker();
    click('new product');
    expect(screen.getByText('new Own')).toBeTruthy();
    click('cancel product');
    click('new product');
    click('create');

    expect(screen.getByText('amount of Ham')).toBeTruthy();
  });

  it('continues with a scanned product', async () => {
    renderPicker();
    click('scan');
    click('close scanner');
    const { onFound } = await scan();
    act(() => onFound(HAM));

    expect(screen.getByText('amount of Ham')).toBeTruthy();
  });

  it('lets the user add an unknown code and reports a failed lookup', async () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    renderPicker();
    const { onMissing, onError } = await scan();
    act(() => onMissing(null));
    expect(screen.getByText('new 590')).toBeTruthy();
    act(() => onError());

    expect(alert).toHaveBeenCalled();
  });
});
