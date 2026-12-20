import type { ApiShoppingRecipe } from './apiTypes';
import { mealRecipeMacros } from './mealIngredients';

function shownRecipe({ recipe, portions, ingredients }: ApiShoppingRecipe) {
  if (!ingredients?.length) {
    const servings = Math.round((portions ?? 1) * (recipe.portions || 1) * 100) / 100;
    return { ...recipe, portions, servings, isChanged: false };
  }
  const { kcal } = mealRecipeMacros({ ingredients: ingredients.map(ingredient => ({ ...ingredient, included: true })) }, recipe);
  return { ...recipe, ingredients, kcal, portions, servings: Math.round((portions ?? 1) * 100) / 100, isChanged: true };
}

function entryKey({ recipe, ingredients }: ApiShoppingRecipe): string {
  return JSON.stringify([recipe.id, (ingredients ?? []).map(({ name, amount, unit }) => [name, amount, unit])]);
}

export function uniqueListRecipes(entries: ApiShoppingRecipe[]) {
  return [...new Map(entries.map(entry => [entryKey(entry), shownRecipe(entry)])).values()];
}
