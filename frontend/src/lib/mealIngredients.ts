import type { ApiMealIngredientInput, ApiRecipeIngredient } from './apiTypes';
import type { MacroValues } from './macros';
import { ingredientFactor, ingredientGrams } from './recipeIngredient';

export type MealIngredient = ApiRecipeIngredient & { included: boolean };

type WithIngredients = { ingredients?: MealIngredient[] | null };

type RecipeMacros = { id?: string } & { [Macro in keyof MacroValues]?: number | null };

const AMOUNT_TOLERANCE = 1e-6;
const NO_MACROS: MacroValues = { kcal: 0, protein: 0, fat: 0, carbs: 0 };

export function ingredientsForPortion(
  ingredients: ApiRecipeIngredient[] | null | undefined,
  portions: number | null | undefined,
): MealIngredient[] {
  const count = portions && portions > 0 ? portions : 1;
  return (ingredients ?? []).map(ingredient => ({
    ...ingredient,
    amount: (Number(ingredient.amount) || 0) / count,
    included: true,
  }));
}

export function includedIngredients(ingredients: MealIngredient[]): MealIngredient[] {
  return ingredients.filter(ingredient => ingredient.included);
}

export function sameIngredients(ingredients: MealIngredient[], original: MealIngredient[]): boolean {
  return ingredients.length === original.length && ingredients.every((ingredient, index) => {
    const other = original[index];
    return ingredient.included === other.included
      && ingredient.name === other.name
      && ingredient.unit === other.unit
      && Math.abs(ingredient.amount - other.amount) < AMOUNT_TOLERANCE
      && (ingredient.product?.id ?? null) === (other.product?.id ?? null);
  });
}

export function portionMacros(ingredients: MealIngredient[]): MacroValues | null {
  const known = ingredients.flatMap(ingredient => {
    const factor = ingredientFactor(ingredient);
    return factor == null || ingredient.product?.kcal == null ? [] : [{ included: ingredient.included, product: ingredient.product, factor }];
  });
  if (known.length === 0) return null;
  return known.filter(ingredient => ingredient.included).reduce((sum, { product, factor }) => ({
    kcal: sum.kcal + product.kcal * factor,
    protein: sum.protein + (product.protein || 0) * factor,
    fat: sum.fat + (product.fat || 0) * factor,
    carbs: sum.carbs + (product.carbs || 0) * factor,
  }), NO_MACROS);
}

export function portionWeight(ingredients: MealIngredient[]): number {
  return includedIngredients(ingredients).reduce((sum, ingredient) => sum + (ingredientGrams(ingredient) ?? 0), 0);
}

export function ownIngredients(meal: WithIngredients): MealIngredient[] | null {
  return meal.ingredients?.length ? meal.ingredients : null;
}

export function isAdjustedMeal(meal: WithIngredients): boolean {
  return ownIngredients(meal) !== null;
}

export function mealRecipeMacros(meal: WithIngredients, recipe: RecipeMacros): MacroValues {
  const own = ownIngredients(meal);
  return (own && portionMacros(own)) ?? {
    kcal: recipe.kcal ?? 0,
    protein: recipe.protein ?? 0,
    fat: recipe.fat ?? 0,
    carbs: recipe.carbs ?? 0,
  };
}

export function ingredientsPayload(ingredients: MealIngredient[]): ApiMealIngredientInput[] {
  return ingredients.map(({ name, amount, unit, section, included, product }) => ({
    name,
    amount,
    unit,
    section: section ?? null,
    included,
    product: product ? { id: product.id } : null,
  }));
}

function amountStep(amount: number, unit: string, direction: 1 | -1): number {
  if (unit === 'g' || unit === 'ml') return amount < 50 || (amount === 50 && direction < 0) ? 5 : 10;
  return unit === 'piece' && (amount > 1 || (amount === 1 && direction > 0)) ? 1 : 0.5;
}

export function steppedAmount(amount: number, unit: string, direction: 1 | -1): number {
  const step = amountStep(amount, unit, direction);
  const steps = amount / step;
  const next = direction > 0 ? Math.floor(steps + AMOUNT_TOLERANCE) + 1 : Math.ceil(steps - AMOUNT_TOLERANCE) - 1;
  return next > 0 ? next * step : amount;
}
