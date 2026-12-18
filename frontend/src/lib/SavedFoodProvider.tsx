import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from './apiClient';
import type { Product, RecipeSummary } from './apiTypes';
import { useAppData } from './AppDataContext';
import { SavedFoodContext, currentSavedRecipes, matchesSavedRecipes } from './savedFood';

interface SavedFoodLists {
  savedProducts: Product[] | null;
  ownProducts: Product[] | null;
  savedRecipes: RecipeSummary[] | null;
}

interface SavedFoodState extends SavedFoodLists {
  userId: string | null;
  failed: boolean;
}

function unknownLists(userId: string | null): SavedFoodState {
  return { userId, failed: false, savedProducts: null, ownProducts: null, savedRecipes: null };
}

function withProductFirst(products: Product[] | null, product: Product) {
  return products && [product, ...products.filter(known => known.id !== product.id)];
}

function withProductReplaced(products: Product[] | null, product: Product) {
  return products && products.map(known => (known.id === product.id ? product : known));
}

function withoutProduct(products: Product[] | null, id: string) {
  return products && products.filter(known => known.id !== id);
}

async function fetchLists(): Promise<SavedFoodLists> {
  const [savedProducts, ownProducts, savedRecipes] = await Promise.all([
    api.products.saved().catch(() => null),
    api.products.own().catch(() => null),
    api.recipes.saved().catch(() => null),
  ]);
  return { savedProducts, ownProducts, savedRecipes };
}

export function SavedFoodProvider({ children }: { children: ReactNode }) {
  const { user, recipes, loading: recipesLoading, refreshRecipes } = useAppData();
  const userId = user?.userId ?? null;
  const [state, setState] = useState(() => unknownLists(userId));
  const latestRequest = useRef(0);
  const localChanges = useRef(0);
  const current = state.userId === userId ? state : unknownLists(userId);

  const refresh = useCallback(async () => {
    if (!userId) return;
    const request = ++latestRequest.current;
    setState(previous => (previous.failed ? { ...previous, failed: false } : previous));
    let changesBefore: number;
    let lists: SavedFoodLists;
    do {
      changesBefore = localChanges.current;
      lists = await fetchLists();
      if (request !== latestRequest.current) return;
    } while (changesBefore !== localChanges.current);
    setState(previous => {
      const known = previous.userId === userId ? previous : unknownLists(userId);
      const savedProducts = lists.savedProducts ?? known.savedProducts;
      const ownProducts = lists.ownProducts ?? known.ownProducts;
      return {
        userId,
        failed: savedProducts === null || ownProducts === null,
        savedProducts,
        ownProducts,
        savedRecipes: lists.savedRecipes ?? known.savedRecipes,
      };
    });
  }, [userId]);

  const refreshOutdatedRecipes = useEffectEvent(() => {
    if (recipesLoading || current.savedRecipes === null) return;
    if (!matchesSavedRecipes(current.savedRecipes, recipes)) void refreshRecipes();
  });

  useEffect(() => refreshOutdatedRecipes(), [state.savedRecipes]);

  const applyLocalChange = useCallback((update: (lists: SavedFoodLists) => Partial<SavedFoodLists>) => {
    localChanges.current++;
    setState(previous => (previous.userId === userId ? { ...previous, ...update(previous) } : previous));
  }, [userId]);

  const addOwnProduct = useCallback((product: Product) => applyLocalChange(lists => ({
    ownProducts: withProductFirst(lists.ownProducts, product),
  })), [applyLocalChange]);

  const updateProduct = useCallback((product: Product) => applyLocalChange(lists => ({
    ownProducts: withProductReplaced(lists.ownProducts, product),
    savedProducts: withProductReplaced(lists.savedProducts, product),
  })), [applyLocalChange]);

  const setProductSaved = useCallback((product: Product, saved: boolean) => applyLocalChange(lists => ({
    savedProducts: saved ? withProductFirst(lists.savedProducts, product) : withoutProduct(lists.savedProducts, product.id),
  })), [applyLocalChange]);

  const forgetProduct = useCallback((id: string) => applyLocalChange(lists => ({
    ownProducts: withoutProduct(lists.ownProducts, id),
    savedProducts: withoutProduct(lists.savedProducts, id),
  })), [applyLocalChange]);

  const addOwnVersion = useCallback((original: Product, ownVersion: Product) => applyLocalChange(lists => ({
    ownProducts: withProductFirst(lists.ownProducts, ownVersion),
    savedProducts: withoutProduct(lists.savedProducts, original.id),
  })), [applyLocalChange]);

  const savedRecipes = useMemo(() => currentSavedRecipes(current.savedRecipes, recipes), [current.savedRecipes, recipes]);

  const { savedProducts, ownProducts, failed } = current;
  const value = useMemo(() => ({
    savedProducts, ownProducts, savedRecipes, failed, refresh, addOwnProduct, addOwnVersion, updateProduct, setProductSaved, forgetProduct,
  }), [savedProducts, ownProducts, savedRecipes, failed, refresh, addOwnProduct, addOwnVersion, updateProduct, setProductSaved, forgetProduct]);

  return <SavedFoodContext.Provider value={value}>{children}</SavedFoodContext.Provider>;
}
