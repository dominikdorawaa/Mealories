import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addPlanMealsToShoppingList, buildShoppingAdditions, refId, toggleMealIds, type PlanMeal } from './shoppingFromPlan';
import { measure, withMeasures } from './measureFixtures';

const mocks = vi.hoisted(() => ({
  getRecipe: vi.fn(),
  addItem: vi.fn(),
  addRecipe: vi.fn(),
}));

vi.mock('./apiClient', () => ({
  api: {
    recipes: { getById: mocks.getRecipe },
    shoppingList: { addItem: mocks.addItem, addRecipe: mocks.addRecipe },
  },
}));

const OMELETTE = {
  id: 'r1',
  portions: 2,
  ingredients: [
    { name: 'Eggs', amount: 4, unit: 'pcs' },
    { name: 'Milk', amount: '100', unit: 'ml' },
  ],
};
const PANCAKES = {
  id: 'r2',
  portions: null,
  ingredients: [
    { name: 'milk', amount: 200, unit: 'ML' },
    { name: 'Flour', amount: 150, unit: 'g' },
  ],
};

function meal(id: string, extra: Partial<PlanMeal> = {}): PlanMeal {
  return { id, meal_date: '2026-10-17', meal_type: 'breakfast', ...extra };
}

beforeEach(() => {
  mocks.getRecipe.mockReset();
  mocks.addItem.mockReset().mockResolvedValue({});
  mocks.addRecipe.mockReset().mockResolvedValue({});
});

describe('refId', () => {
  it('reads an id from a plain id or a nested object', () => {
    expect(refId('r1')).toBe('r1');
    expect(refId({ id: 'r2' })).toBe('r2');
    expect(refId(null)).toBeNull();
    expect(refId(undefined)).toBeNull();
    expect(refId('')).toBeNull();
  });
});

describe('toggleMealIds', () => {
  it('selects all given meals when any of them is missing', () => {
    expect(toggleMealIds(['a'], ['a', 'b'])).toEqual(['a', 'b']);
  });

  it('unselects the given meals when all of them are selected', () => {
    expect(toggleMealIds(['a', 'b', 'c'], ['a', 'b'])).toEqual(['c']);
  });

  it('does nothing for an empty group', () => {
    expect(toggleMealIds(['a'], [])).toEqual(['a']);
  });
});

describe('buildShoppingAdditions', () => {
  it('buys what was changed for this meal instead of the recipe', () => {
    const ingredients = [
      { name: 'Eggs', amount: 1, unit: 'pcs', included: true },
      { name: 'Milk', amount: 50, unit: 'ml', included: false },
      { name: 'Ham', amount: 30, unit: 'g', included: true },
    ];

    const { items, listRecipes } = buildShoppingAdditions(
      [meal('m1', { recipe: 'r1', portions_consumed: 2, ingredients }), meal('m2', { recipe: 'r1', portions_consumed: 1 })],
      [OMELETTE],
    );

    expect(items).toEqual([
      { ingredient_name: 'Eggs', quantity: 4, unit: 'pcs' },
      { ingredient_name: 'Ham', quantity: 60, unit: 'g' },
      { ingredient_name: 'Milk', quantity: 50, unit: 'ml' },
    ]);
    expect(listRecipes).toEqual([
      { recipe: { id: 'r1' }, portions: 2, meal_id: 'm1' },
      { recipe: { id: 'r1' }, portions: 0.5 },
    ]);
  });

  it('joins meals changed the same way and separates those changed differently', () => {
    const eggs = (amount: number) => [{ name: 'Eggs', amount, unit: 'pcs', included: true }];

    const { listRecipes } = buildShoppingAdditions([
      meal('m1', { recipe: 'r1', portions_consumed: 1, ingredients: eggs(1) }),
      meal('m2', { recipe: 'r1', portions_consumed: 2, ingredients: eggs(1) }),
      meal('m3', { recipe: 'r1', portions_consumed: 1, ingredients: eggs(3) }),
    ], [OMELETTE]);

    expect(listRecipes).toEqual([
      { recipe: { id: 'r1' }, portions: 3, meal_id: 'm1' },
      { recipe: { id: 'r1' }, portions: 1, meal_id: 'm3' },
    ]);
  });

  it('scales ingredients by eaten portions and merges the same name and unit', () => {
    const meals = [
      meal('m1', { recipe: { id: 'r1' }, portions_consumed: 1 }),
      meal('m2', { recipe: 'r1', portions_consumed: null }),
      meal('m3', { recipe: 'r2', portions_consumed: 0.5 }),
      meal('m4', { product: 'p1' }),
      meal('m5', { recipe: 'missing' }),
    ];

    const { items, listRecipes } = buildShoppingAdditions(meals, [OMELETTE, PANCAKES]);

    expect(items).toEqual([
      { ingredient_name: 'Eggs', quantity: 4, unit: 'pcs' },
      { ingredient_name: 'Milk', quantity: 200, unit: 'ml' },
      { ingredient_name: 'Flour', quantity: 75, unit: 'g' },
    ]);
    expect(listRecipes).toEqual([
      { recipe: { id: 'r1' }, portions: 1 },
      { recipe: { id: 'r2' }, portions: 0.5 },
    ]);
  });

  it('lists measured ingredients in the units the shopping list already uses', () => {
    const honey = withMeasures({ unit: '100g' }, measure('tbsp', 25), measure('package', 400));
    const recipe = {
      id: 'r7',
      portions: 1,
      ingredients: [
        { name: 'Honey', amount: 2, unit: 'tbsp', product: honey },
        { name: 'Honey', amount: 1, unit: 'tbsp', product: honey },
        { name: 'Honey jar', amount: 1, unit: 'package', product: honey },
        { name: 'Eggs', amount: 2, unit: 'piece', product: null },
        { name: 'Salt', amount: 1, unit: 'pinch', product: null },
      ],
    };

    const { items } = buildShoppingAdditions([meal('m1', { recipe: 'r7' })], [recipe]);

    expect(items).toEqual([
      { ingredient_name: 'Honey', quantity: 3, unit: 'łyżki' },
      { ingredient_name: 'Honey jar', quantity: 1, unit: 'opak' },
      { ingredient_name: 'Eggs', quantity: 2, unit: 'szt' },
      { ingredient_name: 'Salt', quantity: 1, unit: 'pinch' },
    ]);
  });

  it('keeps a recipe without ingredients in the recipe portions', () => {
    const { items, listRecipes } = buildShoppingAdditions([meal('m1', { recipe: 'r3' })], [{ id: 'r3' }]);

    expect(items).toEqual([]);
    expect(listRecipes).toEqual([{ recipe: { id: 'r3' }, portions: 1 }]);
  });
});

describe('addPlanMealsToShoppingList', () => {
  it('fetches each recipe once and saves the merged items and recipe portions', async () => {
    mocks.getRecipe.mockImplementation(async (id: string) => (id === 'r1' ? OMELETTE : PANCAKES));

    const result = await addPlanMealsToShoppingList([
      meal('m1', { recipe: 'r1', portions_consumed: 2 }),
      meal('m2', { recipe: 'r1', portions_consumed: 2 }),
      meal('m3', { recipe: 'r2' }),
    ]);

    expect(result).toBe('added');
    expect(mocks.getRecipe.mock.calls).toEqual([['r1'], ['r2']]);
    expect(mocks.addItem.mock.calls.map(call => call[0])).toEqual([
      { ingredient_name: 'Eggs', quantity: 8, unit: 'pcs' },
      { ingredient_name: 'Milk', quantity: 400, unit: 'ml' },
      { ingredient_name: 'Flour', quantity: 150, unit: 'g' },
    ]);
    expect(mocks.addRecipe.mock.calls.map(call => call[0])).toEqual([
      { recipe: { id: 'r1' }, portions: 2 },
      { recipe: { id: 'r2' }, portions: 1 },
    ]);
  });

  it('reports when no selected meal is a recipe', async () => {
    expect(await addPlanMealsToShoppingList([meal('m1', { product: 'p1' }), meal('m2')])).toBe('no-recipes');
    expect(await addPlanMealsToShoppingList([])).toBe('no-recipes');
    expect(mocks.getRecipe).not.toHaveBeenCalled();
  });

  it('reports when the selected recipes have no ingredients', async () => {
    mocks.getRecipe.mockResolvedValue({ id: 'r1', ingredients: [] });

    expect(await addPlanMealsToShoppingList([meal('m1', { recipe: 'r1' })])).toBe('no-ingredients');
    expect(mocks.addItem).not.toHaveBeenCalled();
    expect(mocks.addRecipe).not.toHaveBeenCalled();
  });

  it('passes on a failed save', async () => {
    mocks.getRecipe.mockResolvedValue(OMELETTE);
    mocks.addItem.mockRejectedValue(new Error('offline'));

    await expect(addPlanMealsToShoppingList([meal('m1', { recipe: 'r1' })])).rejects.toThrow('offline');
  });
});
