import { createContext, useContext } from 'react';
import type { Product, RecipeSummary } from './apiTypes';

export interface SavedFood {
  savedProducts: Product[];
  ownProducts: Product[];
  savedRecipes: RecipeSummary[];
  loaded: boolean;
  refresh: () => Promise<void>;
  addOwnProduct: (product: Product) => void;
  updateProduct: (product: Product) => void;
  setProductSaved: (product: Product, saved: boolean) => void;
  forgetProduct: (id: string) => void;
}

export const SavedFoodContext = createContext<SavedFood>({
  savedProducts: [],
  ownProducts: [],
  savedRecipes: [],
  loaded: false,
  refresh: async () => {},
  addOwnProduct: () => {},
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

export const useSavedFood = () => useContext(SavedFoodContext);
