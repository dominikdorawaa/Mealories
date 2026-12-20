import { api } from './apiClient';
import type { ApiShoppingRecipeInput } from './apiTypes';
import { includedIngredients, isAdjustedMeal, ownIngredients, sameIngredients, type MealIngredient } from './mealIngredients';
import { shoppingUnit, type MeasuredProduct } from './measures';

export type ShoppingFromPlanResult = 'added' | 'no-recipes' | 'no-ingredients';

type EntityRef = string | { id: string } | null | undefined;

export interface PlanMeal {
  id: string;
  meal_date: string;
  meal_type: string;
  recipe?: EntityRef;
  product?: EntityRef;
  portions_consumed?: number | null;
  manual_name?: string | null;
  ingredients?: MealIngredient[] | null;
}

export interface RecipeIngredient {
  name: string;
  amount: number | string;
  unit: string;
  product?: MeasuredProduct | null;
}

export interface RecipeWithIngredients {
  id: string;
  portions?: number | null;
  ingredients?: RecipeIngredient[] | null;
}

export interface ShoppingItemDraft {
  ingredient_name: string;
  quantity: number;
  unit: string;
}

export const refId = (ref: EntityRef) => (typeof ref === 'object' && ref !== null ? ref.id : ref) || null;

export function toggleMealIds(selected: string[], ids: string[]): string[] {
  const allSelected = ids.length > 0 && ids.every(id => selected.includes(id));
  return allSelected ? selected.filter(id => !ids.includes(id)) : [...new Set([...selected, ...ids])];
}

export function buildShoppingAdditions(meals: PlanMeal[], recipes: RecipeWithIngredients[]) {
  const items = new Map<string, ShoppingItemDraft>();
  const listRecipes: { entry: ApiShoppingRecipeInput; own: MealIngredient[] | null }[] = [];

  meals.forEach(meal => {
    const recipe = recipes.find(r => r.id === refId(meal.recipe));
    if (!recipe) return;

    const portions = meal.portions_consumed || 1.0;
    const own = ownIngredients(meal);
    const ingredients: RecipeIngredient[] = own ? includedIngredients(own) : recipe.ingredients ?? [];
    const factor = own ? portions : portions / (recipe.portions || 1.0);
    const listed = listRecipes.find(({ entry, own: other }) => entry.recipe.id === recipe.id
      && (own && other ? sameIngredients(own, other) : own === other));
    if (listed) listed.entry.portions += factor;
    else listRecipes.push({ entry: { recipe: { id: recipe.id }, portions: factor, ...(own && { meal_id: meal.id }) }, own });

    ingredients.forEach(ingredient => {
      const unit = shoppingUnit(ingredient.unit, ingredient.product);
      const key = `${ingredient.name.toLowerCase()}_${unit.toLowerCase()}`;
      const scaledAmount = Number(ingredient.amount) * factor;
      const existing = items.get(key);
      if (existing) {
        existing.quantity += scaledAmount;
      } else {
        items.set(key, { ingredient_name: ingredient.name, quantity: scaledAmount, unit });
      }
    });
  });

  return { items: [...items.values()], listRecipes: listRecipes.map(({ entry }) => entry) };
}

export async function addPlanMealsToShoppingList(meals: PlanMeal[]): Promise<ShoppingFromPlanResult> {
  const recipeIds = [...new Set(meals.map(meal => refId(meal.recipe)).filter((id): id is string => !!id))];
  if (recipeIds.length === 0) return 'no-recipes';

  const recipes: RecipeWithIngredients[] = await Promise.all(recipeIds.map(id => api.recipes.getById(id)));
  if (!meals.some(isAdjustedMeal) && !recipes.some(recipe => recipe.ingredients?.length)) return 'no-ingredients';

  const { items, listRecipes } = buildShoppingAdditions(meals, recipes);
  await Promise.all([
    ...items.map(item => api.shoppingList.addItem(item)),
    ...listRecipes.map(entry => api.shoppingList.addRecipe(entry)),
  ]);
  return 'added';
}
