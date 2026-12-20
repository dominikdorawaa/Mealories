import { describe, expect, it } from 'vitest';
import type { ApiRecipeIngredient, Product } from './apiTypes';
import {
  ingredientsForPortion,
  ingredientsPayload,
  mealRecipeMacros,
  portionMacros,
  portionWeight,
  sameIngredients,
  steppedAmount,
  type MealIngredient,
} from './mealIngredients';

const EGGS: Product = { id: 'eggs', name: 'Eggs', kcal: 140, protein: 12, fat: 10, carbs: 1, unit: '100g' };
const BACON: Product = { id: 'bacon', name: 'Bacon', kcal: 400, protein: 14, fat: 38, carbs: 0, unit: '100g' };
const RECIPE = {
  id: 'r1',
  kcal: 480,
  protein: 25,
  fat: 34,
  carbs: 1.5,
  portions: 2,
  ingredients: [
    { id: 'i1', name: 'Eggs', amount: 300, unit: 'g', product: EGGS, section: 'Base' },
    { id: 'i2', name: 'Bacon', amount: 100, unit: 'g', product: BACON },
  ] as ApiRecipeIngredient[],
};

const onePortion = () => ingredientsForPortion(RECIPE.ingredients, 2);
const without = (name: string): MealIngredient[] =>
  onePortion().map(ingredient => ({ ...ingredient, included: ingredient.name !== name }));

describe('ingredientsForPortion', () => {
  it('lists every recipe ingredient in the amount of one portion', () => {
    expect(onePortion().map(({ name, amount, included }) => ({ name, amount, included }))).toEqual([
      { name: 'Eggs', amount: 150, included: true },
      { name: 'Bacon', amount: 50, included: true },
    ]);
  });

  it('treats a recipe without portions as one portion', () => {
    expect(ingredientsForPortion(RECIPE.ingredients, null)[0].amount).toBe(300);
    expect(ingredientsForPortion(null, 2)).toEqual([]);
  });
});

describe('sameIngredients', () => {
  it('recognizes ingredients that were not changed', () => {
    expect(sameIngredients(onePortion(), onePortion())).toBe(true);
  });

  it('notices a skipped, changed, replaced or added ingredient', () => {
    const [eggs, bacon] = onePortion();

    expect(sameIngredients(without('Bacon'), onePortion())).toBe(false);
    expect(sameIngredients([{ ...eggs, amount: 100 }, bacon], onePortion())).toBe(false);
    expect(sameIngredients([{ ...eggs, unit: 'piece' }, bacon], onePortion())).toBe(false);
    expect(sameIngredients([{ ...eggs, product: BACON }, bacon], onePortion())).toBe(false);
    expect(sameIngredients([eggs, bacon, { ...bacon, name: 'Ham' }], onePortion())).toBe(false);
  });
});

describe('portionMacros', () => {
  it('counts only included ingredients', () => {
    expect(portionMacros(without('Bacon'))).toEqual({ kcal: 210, protein: 18, fat: 15, carbs: 1.5 });
  });

  it('is unknown when no ingredient has nutrition', () => {
    expect(portionMacros([{ name: 'Salt', amount: 1, unit: 'g', included: true }])).toBeNull();
  });

  it('is zero when every ingredient with nutrition was skipped', () => {
    const salt = { name: 'Salt', amount: 1, unit: 'g', included: true };
    expect(portionMacros([...without('Bacon').map(item => ({ ...item, included: false })), salt])?.kcal).toBe(0);
  });
});

describe('portionWeight', () => {
  it('adds up the weight of included ingredients', () => {
    expect(portionWeight(onePortion())).toBe(200);
    expect(portionWeight(without('Bacon'))).toBe(150);
  });
});

describe('mealRecipeMacros', () => {
  it('uses the recipe when the meal has no changes', () => {
    expect(mealRecipeMacros({ ingredients: [] }, RECIPE).kcal).toBe(480);
    expect(mealRecipeMacros({}, { id: 'r2' })).toEqual({ kcal: 0, protein: 0, fat: 0, carbs: 0 });
  });

  it('uses the ingredients changed for this meal', () => {
    expect(mealRecipeMacros({ ingredients: without('Bacon') }, RECIPE).kcal).toBe(210);
  });

  it('falls back to the recipe when changed ingredients have no nutrition', () => {
    expect(mealRecipeMacros({ ingredients: [{ name: 'Salt', amount: 1, unit: 'g', included: true }] }, RECIPE).kcal).toBe(480);
  });
});

describe('ingredientsPayload', () => {
  it('sends products as references and keeps skipped ingredients', () => {
    expect(ingredientsPayload(without('Bacon'))).toEqual([
      { name: 'Eggs', amount: 150, unit: 'g', section: 'Base', included: true, product: { id: 'eggs' } },
      { name: 'Bacon', amount: 50, unit: 'g', section: null, included: false, product: { id: 'bacon' } },
    ]);
    expect(ingredientsPayload([{ name: 'Salt', amount: 1, unit: 'g', included: true }])[0].product).toBeNull();
  });
});

describe('steppedAmount', () => {
  it('moves grams by 5 or 10 and other measures by one or a half', () => {
    expect(steppedAmount(80, 'g', 1)).toBe(90);
    expect(steppedAmount(80, 'g', -1)).toBe(70);
    expect(steppedAmount(10, 'g', -1)).toBe(5);
    expect(steppedAmount(200, 'ml', 1)).toBe(210);
    expect(steppedAmount(6, 'piece', -1)).toBe(5);
    expect(steppedAmount(1, 'piece', -1)).toBe(0.5);
    expect(steppedAmount(1, 'tbsp', 1)).toBe(1.5);
  });

  it('lands on round amounts and never reaches zero', () => {
    expect(steppedAmount(33.3, 'g', 1)).toBe(35);
    expect(steppedAmount(33.3, 'g', -1)).toBe(30);
    expect(steppedAmount(5, 'g', -1)).toBe(5);
    expect(steppedAmount(2, 'g', -1)).toBe(2);
    expect(steppedAmount(0.5, 'piece', -1)).toBe(0.5);
  });
});
