import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IngredientPicker } from './IngredientPicker';

const HAM = { id: 'ham', name: 'Ham' };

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
vi.mock('./ProductBarcodeScanner', () => ({
  ProductBarcodeScanner: ({ onFound, onCreate, onClose }: { onFound: (product: unknown) => void; onCreate: (draft: { barCode: string }) => void; onClose: () => void }) => (
    <>
      <button onClick={() => onFound(HAM)}>found</button>
      <button onClick={() => onCreate({ barCode: '590' })}>unknown</button>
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

  it('continues with a scanned product', () => {
    renderPicker();
    click('scan');
    click('close scanner');
    expect(screen.queryByText('found')).toBeNull();
    click('scan');
    click('found');

    expect(screen.getByText('amount of Ham')).toBeTruthy();
  });

  it('lets the user add an unknown code', () => {
    renderPicker();
    click('scan');
    click('unknown');

    expect(screen.getByText('new 590')).toBeTruthy();
  });
});
