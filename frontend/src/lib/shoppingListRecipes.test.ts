import { describe, expect, it } from 'vitest';
import type { ApiShoppingRecipe } from './apiTypes';
import { uniqueListRecipes } from './shoppingListRecipes';

const EGGS = { id: 'eggs', name: 'Eggs', kcal: 140, protein: 12, fat: 10, carbs: 1, unit: '100g' };
const RECIPE = { id: 'r1', name: 'Scrambled eggs', kcal: 400, portions: 2, ingredients: [{ name: 'Bacon', amount: 100, unit: 'g' }] };

const entry = (portions: number | null, ingredients: unknown[] = [], recipe: object = RECIPE) =>
  ({ id: 'l1', recipe, portions, ingredients, created_at: null }) as unknown as ApiShoppingRecipe;
const eggs = (amount: number) => [{ name: 'Eggs', amount, unit: 'g', product: EGGS }];

describe('uniqueListRecipes', () => {
  it('shows how many portions of an unchanged recipe were added', () => {
    expect(uniqueListRecipes([entry(1.5)])).toEqual([{ ...RECIPE, portions: 1.5, servings: 3, isChanged: false }]);
    expect(uniqueListRecipes([entry(null, [], { id: 'r2' })])[0].servings).toBe(1);
  });

  it('shows a changed meal with its own ingredients and calories', () => {
    expect(uniqueListRecipes([entry(2, eggs(100))])).toEqual([
      { ...RECIPE, ingredients: eggs(100), kcal: 140, portions: 2, servings: 2, isChanged: true },
    ]);
    expect(uniqueListRecipes([entry(null, eggs(100))])[0].servings).toBe(1);
  });

  it('keeps the latest entry of the same version and separates different versions', () => {
    const shown = uniqueListRecipes([entry(1), entry(2, eggs(100)), entry(0.5), entry(1, eggs(50)), entry(3, eggs(100))]);

    expect(shown.map(recipe => [recipe.isChanged, recipe.portions])).toEqual([[false, 0.5], [true, 3], [true, 1]]);
  });
});
