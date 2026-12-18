import { createContext, useContext } from 'react';
import type { Product, RecipeSummary } from './apiTypes';

export interface SavedFood {
  savedProducts: Product[] | null;
  ownProducts: Product[] | null;
  savedRecipes: RecipeSummary[];
  failed: boolean;
  refresh: () => Promise<void>;
  addOwnProduct: (product: Product) => void;
  addOwnVersion: (original: Product, ownVersion: Product) => void;
  updateProduct: (product: Product) => void;
  setProductSaved: (product: Product, saved: boolean) => void;
  forgetProduct: (id: string) => void;
}

export const SavedFoodContext = createContext<SavedFood>({
  savedProducts: null,
  ownProducts: null,
  savedRecipes: [],
  failed: false,
  refresh: async () => {},
  addOwnProduct: () => {},
  addOwnVersion: () => {},
  updateProduct: () => {},
  setProductSaved: () => {},
  forgetProduct: () => {},
});

export function currentSavedRecipes(saved: RecipeSummary[] | null, recipes: RecipeSummary[]): RecipeSummary[] {
  if (saved === null) return recipes.filter(recipe => recipe.saved === true);
  if (recipes.length === 0) return saved;
  const savedOrder = new Map(saved.map((recipe, index) => [recipe.id, index]));
  const position = (recipe: RecipeSummary) => savedOrder.get(recipe.id) ?? -1;
  return recipes.filter(recipe => recipe.saved === true).sort((first, second) => position(first) - position(second));
}

export function matchesSavedRecipes(saved: RecipeSummary[], recipes: RecipeSummary[]): boolean {
  const flaggedIds = new Set(recipes.filter(recipe => recipe.saved === true).map(recipe => recipe.id));
  return saved.length === flaggedIds.size && saved.every(recipe => flaggedIds.has(recipe.id));
}

export const useSavedFood = () => useContext(SavedFoodContext);
