import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { Product, RecipeSummary } from './apiTypes';
import { SavedFoodProvider } from './SavedFoodContext';
import { currentSavedRecipes, useSavedFood } from './savedFood';

const mocks = vi.hoisted(() => ({
  savedProducts: vi.fn(),
  ownProducts: vi.fn(),
  savedRecipes: vi.fn(),
  user: { userId: 'user-1' } as { userId: string } | null,
  recipes: [] as object[],
}));

vi.mock('./apiClient', () => ({
  api: {
    products: { saved: mocks.savedProducts, own: mocks.ownProducts },
    recipes: { saved: mocks.savedRecipes },
  },
}));

vi.mock('./AppDataContext', () => ({
  useAppData: () => ({ user: mocks.user, recipes: mocks.recipes }),
}));

const yogurt = { id: 'p1', name: 'Yogurt', kcal: 60 } as Product;
const bar = { id: 'p2', name: 'Bar', kcal: 200 } as Product;
const oats = { id: 'r1', name: 'Oats', kcal: 350 } as RecipeSummary;

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

function renderStore() {
  return renderHook(() => useSavedFood(), {
    wrapper: ({ children }: { children: ReactNode }) => <SavedFoodProvider>{children}</SavedFoodProvider>,
  });
}

beforeEach(() => {
  mocks.user = { userId: 'user-1' };
  mocks.recipes = [];
  mocks.savedProducts.mockResolvedValue([yogurt]);
  mocks.ownProducts.mockResolvedValue([bar]);
  mocks.savedRecipes.mockResolvedValue([oats]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('SavedFoodProvider', () => {
  it('starts empty and not loaded, then keeps the loaded lists', async () => {
    const { result } = renderStore();
    expect(result.current.loaded).toBe(false);
    expect(result.current.savedProducts).toEqual([]);

    await act(() => result.current.refresh());

    expect(result.current.loaded).toBe(true);
    expect(result.current.savedProducts).toEqual([yogurt]);
    expect(result.current.ownProducts).toEqual([bar]);
    expect(result.current.savedRecipes).toEqual([oats]);
  });

  it('keeps the lists it already has when a background refresh fails', async () => {
    const { result } = renderStore();
    await act(() => result.current.refresh());
    mocks.savedProducts.mockRejectedValue(new Error('offline'));
    mocks.ownProducts.mockRejectedValue(new Error('offline'));
    mocks.savedRecipes.mockRejectedValue(new Error('offline'));

    await act(() => result.current.refresh());

    expect(result.current.savedProducts).toEqual([yogurt]);
    expect(result.current.ownProducts).toEqual([bar]);
    expect(result.current.savedRecipes).toEqual([oats]);
  });

  it('shows empty lists after the first load fails', async () => {
    mocks.savedProducts.mockRejectedValue(new Error('offline'));
    mocks.ownProducts.mockRejectedValue(new Error('offline'));
    const { result } = renderStore();

    await act(() => result.current.refresh());

    expect(result.current.loaded).toBe(true);
    expect(result.current.savedProducts).toEqual([]);
    expect(result.current.ownProducts).toEqual([]);
  });

  it('asks again when a product changes while the first lists are loading', async () => {
    const outdated = deferred<Product[]>();
    mocks.savedProducts.mockReturnValueOnce(outdated.promise).mockResolvedValue([]);
    const { result } = renderStore();

    let refreshing!: Promise<void>;
    act(() => { refreshing = result.current.refresh(); });
    act(() => result.current.setProductSaved(yogurt, false));
    await act(async () => {
      outdated.resolve([yogurt]);
      await refreshing;
    });

    expect(result.current.loaded).toBe(true);
    expect(result.current.savedProducts).toEqual([]);
  });

  it('lets only the newest refresh change the lists', async () => {
    const older = deferred<Product[]>();
    mocks.savedProducts.mockReturnValueOnce(older.promise).mockResolvedValue([bar]);
    const { result } = renderStore();

    let refreshing!: Promise<void>;
    act(() => { refreshing = result.current.refresh(); });
    await act(() => result.current.refresh());
    await act(async () => {
      older.resolve([yogurt]);
      await refreshing;
    });

    expect(result.current.savedProducts).toEqual([bar]);
  });

  it('updates an edited product in both lists and forgets a deleted one everywhere', async () => {
    mocks.savedProducts.mockResolvedValue([yogurt, bar]);
    const { result } = renderStore();
    await act(() => result.current.refresh());

    const renamed = { ...bar, name: 'Protein bar' };
    act(() => result.current.updateProduct(renamed));
    expect(result.current.ownProducts).toEqual([renamed]);
    expect(result.current.savedProducts).toEqual([yogurt, renamed]);

    act(() => result.current.forgetProduct('p2'));
    expect(result.current.ownProducts).toEqual([]);
    expect(result.current.savedProducts).toEqual([yogurt]);
  });

  it('does not add an edited product that is not on a list', async () => {
    const { result } = renderStore();
    await act(() => result.current.refresh());

    act(() => result.current.updateProduct({ id: 'p7', name: 'Other', kcal: 10 } as Product));

    expect(result.current.ownProducts).toEqual([bar]);
    expect(result.current.savedProducts).toEqual([yogurt]);
  });

  it('puts a saved product first and a new own product on top', async () => {
    const { result } = renderStore();
    await act(() => result.current.refresh());
    const kefir = { id: 'p3', name: 'Kefir', kcal: 50 } as Product;

    act(() => result.current.setProductSaved(kefir, true));
    act(() => result.current.addOwnProduct(kefir));

    expect(result.current.savedProducts).toEqual([kefir, yogurt]);
    expect(result.current.ownProducts).toEqual([kefir, bar]);
  });

  it('does not load anything without a signed in user', async () => {
    mocks.user = null;
    const { result } = renderStore();

    await act(() => result.current.refresh());

    expect(mocks.savedProducts).not.toHaveBeenCalled();
    expect(result.current.loaded).toBe(false);
  });

  it('forgets the previous user lists when another user signs in', async () => {
    const { result, rerender } = renderStore();
    await act(() => result.current.refresh());

    mocks.user = { userId: 'user-2' };
    rerender();

    expect(result.current.loaded).toBe(false);
    expect(result.current.savedProducts).toEqual([]);
    mocks.savedProducts.mockResolvedValue([bar]);
    await act(() => result.current.refresh());
    await waitFor(() => expect(result.current.savedProducts).toEqual([bar]));
  });
});

describe('currentSavedRecipes', () => {
  const omelette = { id: 'r2', name: 'Omelette', kcal: 420 } as RecipeSummary;

  it('falls back to saved flags when the saved list is not known', () => {
    expect(currentSavedRecipes(null, [{ ...oats, saved: true }, omelette])).toEqual([{ ...oats, saved: true }]);
  });

  it('drops unsaved and deleted recipes and shows the current version of the rest', () => {
    const renamed = { ...oats, name: 'Baked oats', saved: true };
    const deleted = { id: 'r3', name: 'Soup', kcal: 90 } as RecipeSummary;

    expect(currentSavedRecipes([omelette, deleted, oats], [renamed, { ...omelette, saved: false }])).toEqual([renamed]);
  });

  it('keeps the saving order and puts newly saved recipes first', () => {
    const soup = { id: 'r3', name: 'Soup', kcal: 90, saved: true } as RecipeSummary;
    const savedOats = { ...oats, saved: true };
    const savedOmelette = { ...omelette, saved: true };

    expect(currentSavedRecipes([oats, omelette], [savedOmelette, savedOats, soup])).toEqual([soup, savedOats, savedOmelette]);
  });

  it('uses the loaded saved list when the visible recipes are not available', () => {
    expect(currentSavedRecipes([oats], [])).toEqual([oats]);
  });
});
