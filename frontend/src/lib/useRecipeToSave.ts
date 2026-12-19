import { useState } from 'react';
import type { RecipeSummary } from './apiTypes';

export function useRecipeToSave(recipes: RecipeSummary[], isUnsaved: (recipe: RecipeSummary) => boolean): string | undefined {
  const [shownId, setShownId] = useState<string>();
  if (recipes.some(recipe => recipe.id === shownId)) return shownId;
  const next = recipes.find(isUnsaved)?.id;
  if (next !== shownId) setShownId(next);
  return next;
}
