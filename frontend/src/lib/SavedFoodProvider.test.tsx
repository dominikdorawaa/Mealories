import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { Product, RecipeSummary } from './apiTypes';
import { SavedFoodProvider } from './SavedFoodProvider';
import { currentSavedRecipes, useSavedFood } from './savedFood';

const mocks = vi.hoisted(() => ({
  savedProducts: vi.fn(),
  ownProducts: vi.fn(),
  savedRecipes: vi.fn(),
  user: { userId: 'user-1' } as { userId: string } | null,
  recipes: [] as object[],
  recipesLoading: false,
  refreshRecipes: vi.fn(),
}));

vi.mock('./apiClient', () => ({
  api: {
    products: { saved: mocks.savedProducts, own: mocks.ownProducts },
    recipes: { saved: mocks.savedRecipes },
  },
}));

vi.mock('./AppDataContext', () => ({
  useAppData: () => ({ user: mocks.user, recipes: mocks.recipes, loading: mocks.recipesLoading, refreshRecipes: mocks.refreshRecipes }),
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
  mocks.recipesLoading = false;
  mocks.savedProducts.mockResolvedValue([yogurt]);
  mocks.ownProducts.mockResolvedValue([bar]);
  mocks.savedRecipes.mockResolvedValue([oats]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('SavedFoodProvider', () => {
  it('does not know the lists at first, then keeps the loaded ones', async () => {
    const { result } = renderStore();
    expect(result.current.savedProducts).toBeNull();
    expect(result.current.ownProducts).toBeNull();

    await act(() => result.current.refresh());

    expect(result.current.failed).toBe(false);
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

  it('reports a failed first load instead of empty lists and recovers on the next try', async () => {
    mocks.savedProducts.mockRejectedValueOnce(new Error('offline'));
    const { result } = renderStore();

    await act(() => result.current.refresh());

    expect(result.current.failed).toBe(true);
    expect(result.current.savedProducts).toBeNull();
    expect(result.current.ownProducts).toEqual([bar]);

    let retrying!: Promise<void>;
    act(() => { retrying = result.current.refresh(); });
    expect(result.current.failed).toBe(false);
    await act(() => retrying);
    expect(result.current.savedProducts).toEqual([yogurt]);
  });

  it('does not report a failure when the lists are already known', async () => {
    const { result } = renderStore();
    await act(() => result.current.refresh());
    mocks.savedProducts.mockRejectedValue(new Error('offline'));

    await act(() => result.current.refresh());

    expect(result.current.failed).toBe(false);
  });

  it('keeps lists unknown when a product changes before they load', () => {
    const { result } = renderStore();

    act(() => result.current.setProductSaved(yogurt, true));
    act(() => result.current.addOwnProduct(bar));

    expect(result.current.savedProducts).toBeNull();
    expect(result.current.ownProducts).toBeNull();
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
    expect(result.current.savedProducts).toBeNull();
  });

  it('forgets the previous user lists when another user signs in', async () => {
    const { result, rerender } = renderStore();
    await act(() => result.current.refresh());

    mocks.user = { userId: 'user-2' };
    rerender();

    expect(result.current.savedProducts).toBeNull();
    expect(result.current.ownProducts).toBeNull();
    mocks.savedProducts.mockResolvedValue([bar]);
    await act(() => result.current.refresh());
    expect(result.current.savedProducts).toEqual([bar]);
  });

  it('never shows lists requested by the previous user', async () => {
    const previousUserList = deferred<Product[]>();
    mocks.savedProducts.mockReturnValueOnce(previousUserList.promise);
    const { result, rerender } = renderStore();
    let refreshing!: Promise<void>;
    act(() => { refreshing = result.current.refresh(); });
    const previousUser = result.current;

    mocks.user = { userId: 'user-2' };
    rerender();
    await act(async () => {
      previousUserList.resolve([yogurt]);
      await refreshing;
    });
    expect(result.current.savedProducts).toBeNull();

    mocks.savedProducts.mockResolvedValue([bar]);
    await act(() => result.current.refresh());
    act(() => previousUser.setProductSaved(yogurt, true));
    expect(result.current.savedProducts).toEqual([bar]);
  });

  it('refreshes recipes when the saved list shows a change made on another device', async () => {
    const { result } = renderStore();

    await act(() => result.current.refresh());

    expect(mocks.refreshRecipes).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['recipes already match the saved list', { ...oats, saved: true }, false],
    ['recipes are still loading', { ...oats, saved: false }, true],
  ])('does not refresh recipes when %s', async (_case, recipe, loading) => {
    mocks.recipes = [recipe];
    mocks.recipesLoading = loading;
    const { result } = renderStore();

    await act(() => result.current.refresh());

    expect(mocks.refreshRecipes).not.toHaveBeenCalled();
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
