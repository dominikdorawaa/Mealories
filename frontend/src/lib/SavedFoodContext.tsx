import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from './apiClient';
import type { Product, RecipeSummary } from './apiTypes';
import { useAppData } from './AppDataContext';
import { SavedFoodContext, currentSavedRecipes } from './savedFood';

interface SavedFoodLists {
  savedProducts: Product[];
  ownProducts: Product[];
  savedRecipes: RecipeSummary[] | null;
}

interface SavedFoodState extends SavedFoodLists {
  userId: string | null;
  loaded: boolean;
}

const NO_PRODUCTS: Product[] = [];

function emptyState(userId: string | null): SavedFoodState {
  return { userId, loaded: false, savedProducts: NO_PRODUCTS, ownProducts: NO_PRODUCTS, savedRecipes: null };
}

function withProductFirst(products: Product[], product: Product) {
  return [product, ...products.filter(known => known.id !== product.id)];
}

function withProductReplaced(products: Product[], product: Product) {
  return products.map(known => (known.id === product.id ? product : known));
}

function withoutProduct(products: Product[], id: string) {
  return products.filter(known => known.id !== id);
}

async function fetchLists() {
  const [savedProducts, ownProducts, savedRecipes] = await Promise.all([
    api.products.saved().catch(() => null),
    api.products.own().catch(() => null),
    api.recipes.saved().catch(() => null),
  ]);
  return { savedProducts, ownProducts, savedRecipes };
}

export function SavedFoodProvider({ children }: { children: ReactNode }) {
  const { user, recipes } = useAppData();
  const userId = user?.userId ?? null;
  const [state, setState] = useState(() => emptyState(userId));
  const latestRequest = useRef(0);
  const localChanges = useRef(0);
  const current = state.userId === userId ? state : emptyState(userId);

  const refresh = useCallback(async () => {
    if (!userId) return;
    const request = ++latestRequest.current;
    let changesBefore: number;
    let lists: Awaited<ReturnType<typeof fetchLists>>;
    do {
      changesBefore = localChanges.current;
      lists = await fetchLists();
      if (request !== latestRequest.current) return;
    } while (changesBefore !== localChanges.current);
    setState(previous => {
      const base = previous.userId === userId ? previous : emptyState(userId);
      return {
        userId,
        loaded: true,
        savedProducts: lists.savedProducts ?? base.savedProducts,
        ownProducts: lists.ownProducts ?? base.ownProducts,
        savedRecipes: lists.savedRecipes ?? base.savedRecipes,
      };
    });
  }, [userId]);

  const change = useCallback((update: (lists: SavedFoodState) => Partial<SavedFoodLists>) => {
    localChanges.current++;
    setState(previous => (previous.userId === userId ? { ...previous, ...update(previous) } : previous));
  }, [userId]);

  const addOwnProduct = useCallback((product: Product) => change(lists => ({
    ownProducts: withProductFirst(lists.ownProducts, product),
  })), [change]);

  const updateProduct = useCallback((product: Product) => change(lists => ({
    ownProducts: withProductReplaced(lists.ownProducts, product),
    savedProducts: withProductReplaced(lists.savedProducts, product),
  })), [change]);

  const setProductSaved = useCallback((product: Product, saved: boolean) => change(lists => ({
    savedProducts: saved ? withProductFirst(lists.savedProducts, product) : withoutProduct(lists.savedProducts, product.id),
  })), [change]);

  const forgetProduct = useCallback((id: string) => change(lists => ({
    ownProducts: withoutProduct(lists.ownProducts, id),
    savedProducts: withoutProduct(lists.savedProducts, id),
  })), [change]);

  const savedRecipes = useMemo(() => currentSavedRecipes(current.savedRecipes, recipes), [current.savedRecipes, recipes]);

  const value = useMemo(() => ({
    savedProducts: current.savedProducts,
    ownProducts: current.ownProducts,
    savedRecipes,
    loaded: current.loaded,
    refresh,
    addOwnProduct,
    updateProduct,
    setProductSaved,
    forgetProduct,
  }), [current.savedProducts, current.ownProducts, savedRecipes, current.loaded, refresh, addOwnProduct, updateProduct, setProductSaved, forgetProduct]);

  return <SavedFoodContext.Provider value={value}>{children}</SavedFoodContext.Provider>;
}
