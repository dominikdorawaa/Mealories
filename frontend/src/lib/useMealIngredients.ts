import { useCallback, useMemo, useState } from 'react';
import type { ApiRecipe, Product } from './apiTypes';
import { sectionsFromIngredients } from './ingredientSections';
import { includedIngredients, ingredientsForPortion, ingredientsPayload, ownIngredients, sameIngredients, type MealIngredient } from './mealIngredients';
import type { IngredientQuantity } from './recipeIngredient';

export function useMealIngredients(recipe: ApiRecipe | null) {
  const original = useMemo(
    () => sectionsFromIngredients(ingredientsForPortion(recipe?.ingredients, recipe?.portions)).ingredients,
    [recipe],
  );
  const [saved, setSaved] = useState<MealIngredient[] | null>(null);
  const [draft, setDraft] = useState<MealIngredient[] | null>(null);
  const ingredients = draft ?? original;
  const isUnsaved = !sameIngredients(ingredients, saved ?? original);
  const isChanged = draft !== null && !sameIngredients(draft, original);

  const load = useCallback((mealIngredients: MealIngredient[] | null | undefined) => {
    const own = ownIngredients({ ingredients: mealIngredients });
    setSaved(own);
    setDraft(own);
  }, []);

  const replaceAt = (index: number, changes: Partial<MealIngredient>) =>
    ingredients.map((ingredient, i) => (i === index ? { ...ingredient, ...changes } : ingredient));

  return {
    original,
    ingredients,
    saved,
    changedIngredients: isChanged ? ingredients : null,
    isUnsaved,
    hasIncluded: ingredients.length === 0 || includedIngredients(ingredients).length > 0,
    payload: isUnsaved ? { ingredients: isChanged ? ingredientsPayload(ingredients) : [] } : {},
    load,
    set: setDraft,
    withIncluded: (index: number, included: boolean) => replaceAt(index, { included }),
    withQuantity: (index: number, quantity: IngredientQuantity) => replaceAt(index, quantity),
    withAdded: (product: Product, quantity: IngredientQuantity): MealIngredient[] => [
      ...ingredients,
      { name: product.name, product, included: true, section: ingredients.at(-1)?.section ?? null, ...quantity },
    ],
  };
}
