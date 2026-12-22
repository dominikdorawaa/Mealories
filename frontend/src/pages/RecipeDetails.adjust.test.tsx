import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { RecipeDetails } from './RecipeDetails';
import { FeatureTipsContext, type FeatureTips } from '../lib/featureTips';
import { measure, withMeasures } from '../lib/measureFixtures';
import { t } from '../i18n';

const mocks = vi.hoisted(() => ({ getRecipe: vi.fn(), addMeal: vi.fn(), updateMeal: vi.fn(), getMeal: vi.fn(), refresh: vi.fn() }));

vi.mock('../lib/apiClient', () => ({
  api: { recipes: { getById: mocks.getRecipe }, meals: { add: mocks.addMeal, update: mocks.updateMeal, getById: mocks.getMeal } },
}));

const NO_MEALS: unknown[] = [];

vi.mock('../lib/AppDataContext', () => ({
  useAppData: () => ({
    user: { userId: 'user-1' },
    profile: null,
    userMeals: NO_MEALS,
    refreshMeals: mocks.refresh,
    mealDays: { statusOf: () => 'loaded', load: vi.fn(), retry: vi.fn() },
    getConsumedForDay: () => ({ kcal: 0, protein: 0, fat: 0, carbs: 0 }),
  }),
}));

const HAM = { id: 'ham', name: 'Ham', kcal: 100, protein: 20, fat: 2, carbs: 1, unit: '100g' };

vi.mock('../components/IngredientPicker', () => ({
  IngredientPicker: ({ onPick, onClose }: { onPick: (product: unknown, quantity: unknown) => void; onClose: () => void }) => (
    <>
      <button onClick={() => onPick(HAM, { amount: 60, unit: 'g' })}>pick ham</button>
      <button onClick={onClose}>close picker</button>
    </>
  ),
}));

const EGGS = withMeasures({ id: 'eggs', name: 'Eggs', kcal: 140, protein: 12, fat: 10, carbs: 1, unit: '100g' }, measure('piece', 50, true));
const BACON = { id: 'bacon', name: 'Bacon', kcal: 400, protein: 14, fat: 38, carbs: 0, unit: '100g' };
const RECIPE = {
  id: 'r1',
  name: 'Scrambled eggs',
  kcal: 410,
  protein: 25,
  fat: 34,
  carbs: 1.5,
  portions: 2,
  own: true,
  instructions: [],
  ingredients: [
    { id: 'i1', name: 'Eggs', amount: 6, unit: 'piece', product: EGGS },
    { id: 'i2', name: 'Bacon', amount: 100, unit: 'g', product: BACON },
  ],
};
const PLAN_PATH = '/recipe/r1?selectDate=2026-12-19&selectType=breakfast';
const SAVED_INGREDIENTS = [
  { name: 'Eggs', amount: 2, unit: 'piece', included: true, product: EGGS },
  { name: 'Bacon', amount: 50, unit: 'g', included: false, product: BACON },
];

function renderPage(path = PLAN_PATH, tips: FeatureTips | null = null) {
  return render(
    <FeatureTipsContext.Provider value={tips}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<p>plan screen</p>} />
          <Route path="/recipe/:id" element={<RecipeDetails />} />
        </Routes>
      </MemoryRouter>
    </FeatureTipsContext.Provider>,
  );
}

const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const clickButton = (name: string | RegExp) => fireEvent.click(button(name));
const checkbox = (name: RegExp) => screen.getByRole('checkbox', { name });
const row = (name: string) => screen.getAllByTestId('recipe-ingredient').find(item => item.textContent?.includes(name))!;
const pageKcal = () => screen.getByTestId('amount-kcal').textContent;
const amountOf = (name: string) => new RegExp(`^${t('recipeDetails.changeAmountOf', { name, amount: '' }).trimEnd()}`);

async function startAdjusting() {
  fireEvent.click(await screen.findByRole('button', { name: t('recipeDetails.adjustLabel') }));
}

async function sentMeal() {
  clickButton(/^Dodaj do/);
  await waitFor(() => expect(mocks.addMeal).toHaveBeenCalled());
  return mocks.addMeal.mock.calls[0][0];
}

beforeEach(() => {
  mocks.getRecipe.mockResolvedValue(RECIPE);
  mocks.addMeal.mockResolvedValue({});
  mocks.updateMeal.mockResolvedValue({});
  mocks.refresh.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('RecipeDetails ingredients adjusted for one meal', () => {
  it('adds a recipe adjusted before choosing where it goes in the plan', async () => {
    renderPage('/recipe/r1');
    await startAdjusting();
    fireEvent.click(checkbox(/Bacon/));
    clickButton(t('recipeDetails.adjustDone'));

    clickButton(t('recipeDetails.addToPlan'));
    const sheet = within(screen.getByRole('dialog', { name: 'Scrambled eggs' }));
    expect(sheet.getByText(/· 210 kcal$/)).toBeTruthy();
    fireEvent.click(sheet.getByRole('button', { name: t('mealType.breakfast') }));
    fireEvent.click(sheet.getByRole('button', { name: new RegExp(`^${t('planTarget.addTo.breakfast')}`) }));

    await waitFor(() => expect(mocks.addMeal).toHaveBeenCalled());
    expect(mocks.addMeal.mock.calls[0][0].ingredients).toEqual([
      { name: 'Eggs', amount: 3, unit: 'piece', section: null, included: true, product: { id: 'eggs' } },
      { name: 'Bacon', amount: 50, unit: 'g', section: null, included: false, product: { id: 'bacon' } },
    ]);
  });

  it('does not let a recipe without any ingredient go to the plan', async () => {
    renderPage('/recipe/r1');
    await startAdjusting();
    fireEvent.click(checkbox(/Bacon/));
    fireEvent.click(checkbox(/Eggs/));

    expect(button(t('recipeDetails.addToPlan')).disabled).toBe(true);
  });

  it('adds an untouched recipe without its own ingredients', async () => {
    renderPage();
    await startAdjusting();

    expect(await sentMeal()).not.toHaveProperty('ingredients');
  });

  it('keeps the number of portions of the recipe while adjusting', async () => {
    renderPage();
    await startAdjusting();

    expect(screen.getByText(`2 ${t('recipeDetails.portionWord.few')}`)).toBeTruthy();
    expect(button(amountOf('Bacon')).textContent).toBe('100 g');
    clickButton(t('recipeDetails.fewerPortions'));
    clickButton(t('recipeDetails.fewerPortions'));
    expect(button(amountOf('Bacon')).textContent).toBe('50 g');
  });

  it('skips an ingredient and lets it come back', async () => {
    renderPage();
    await startAdjusting();
    fireEvent.click(checkbox(/Bacon/));

    expect(checkbox(/Bacon/).getAttribute('aria-checked')).toBe('false');
    expect(pageKcal()).toBe('210');
    expect(screen.getByRole('status').textContent).toContain('420 kcal');
    clickButton(t('recipeDetails.adjustDone'));
    expect(row('Bacon').textContent).toContain(t('recipeDetails.skipped'));

    await startAdjusting();
    fireEvent.click(checkbox(/Bacon/));
    expect(pageKcal()).toBe('410');
  });

  it('saves changed amounts for one portion', async () => {
    renderPage();
    await startAdjusting();
    clickButton(amountOf('Eggs'));
    clickButton(t('recipeDetails.lessOf', { name: 'Eggs' }));
    clickButton(t('recipeDetails.lessOf', { name: 'Eggs' }));
    clickButton(t('recipeDetails.moreOf', { name: 'Eggs' }));
    clickButton(t('recipeDetails.lessOf', { name: 'Eggs' }));
    fireEvent.click(checkbox(/Bacon/));

    expect((await sentMeal()).ingredients).toEqual([
      { name: 'Eggs', amount: 2, unit: 'piece', section: null, included: true, product: { id: 'eggs' } },
      { name: 'Bacon', amount: 50, unit: 'g', section: null, included: false, product: { id: 'bacon' } },
    ]);
  });

  it('opens the exact amount from the quick steps', async () => {
    renderPage();
    await startAdjusting();
    clickButton(amountOf('Bacon'));
    clickButton(amountOf('Bacon'));
    fireEvent.change(screen.getByDisplayValue('100'), { target: { value: '37' } });
    clickButton(t('recipeIngredients.save'));
    expect(button(amountOf('Bacon')).textContent).toBe('37 g');

    clickButton(amountOf('Bacon'));
    fireEvent.click(screen.getAllByRole('button', { name: t('recipeIngredients.back') }).at(-1)!);
    expect(button(amountOf('Bacon')).textContent).toBe('37 g');
  });

  it('adds an ingredient and restores the recipe', async () => {
    renderPage();
    await startAdjusting();
    clickButton(t('recipeDetails.addIngredient'));
    clickButton('close picker');
    clickButton(t('recipeDetails.addIngredient'));
    clickButton('pick ham');

    expect(pageKcal()).toBe('440');
    clickButton(t('recipeDetails.adjustReset'));
    expect(screen.queryByRole('checkbox', { name: /Ham/ })).toBeNull();
    expect(pageKcal()).toBe('410');
  });

  it('does not add a meal without any ingredient', async () => {
    renderPage();
    await startAdjusting();
    fireEvent.click(checkbox(/Bacon/));
    fireEvent.click(checkbox(/Eggs/));

    expect(screen.getByRole('alert').textContent).toBe(t('recipeDetails.noneIncluded'));
    expect(button(/^Dodaj do/).disabled).toBe(true);
  });

  it('lowers the weight of a meal given in grams by the skipped ingredient', async () => {
    renderPage();
    await startAdjusting();
    fireEvent.change(screen.getByLabelText(t('amount.unit')), { target: { value: 'g' } });
    fireEvent.click(checkbox(/Bacon/));

    expect((screen.getByLabelText(t('recipeDetails.gramsInput')) as HTMLInputElement).value).toBe('150');
    expect(await sentMeal()).toMatchObject({ portions_consumed: 1, measure_code: 'g', measure_amount: 150 });
  });

  it('opens the saved changes and clears them after restoring the recipe', async () => {
    mocks.getMeal.mockResolvedValue({ id: 'm1', portions_consumed: 1, measure_code: 'g', measure_amount: 100, ingredients: SAVED_INGREDIENTS });
    renderPage(`${PLAN_PATH}&mealId=m1`);

    expect(await screen.findByText(t('recipeDetails.skipped'))).toBeTruthy();
    expect((screen.getByLabelText(t('recipeDetails.gramsInput')) as HTMLInputElement).value).toBe('100');
    expect(button(t('recipeDetails.update')).disabled).toBe(true);
    await startAdjusting();
    clickButton(t('recipeDetails.adjustReset'));
    clickButton(t('recipeDetails.update'));

    await waitFor(() => expect(mocks.updateMeal).toHaveBeenCalledWith('m1', expect.objectContaining({ portions_consumed: 1, ingredients: [] })));
  });

  it('keeps the saved changes when the recipe later becomes the same', async () => {
    const sameAsRecipe = SAVED_INGREDIENTS.map(ingredient => ({ ...ingredient, included: true, amount: ingredient.name === 'Eggs' ? 3 : 50 }));
    mocks.getMeal.mockResolvedValue({ id: 'm1', portions_consumed: 1, measure_code: 'portion', ingredients: sameAsRecipe });
    renderPage(`${PLAN_PATH}&mealId=m1`);
    fireEvent.change(await screen.findByLabelText(t('recipeDetails.portionsInput')), { target: { value: '2' } });
    clickButton(t('recipeDetails.update'));

    await waitFor(() => expect(mocks.updateMeal).toHaveBeenCalled());
    expect(mocks.updateMeal.mock.calls[0][1]).toMatchObject({ portions_consumed: 2 });
    expect(mocks.updateMeal.mock.calls[0][1]).not.toHaveProperty('ingredients');
  });

  it('switches to portions when nothing left in the meal has a known weight', async () => {
    const roll = { id: 'roll', name: 'Roll', kcal: 200, protein: 6, fat: 2, carbs: 40, unit: 'piece' };
    mocks.getRecipe.mockResolvedValue({
      ...RECIPE,
      portions: 1,
      ingredients: [{ id: 'i1', name: 'Roll', amount: 1, unit: 'piece', product: roll }, { id: 'i2', name: 'Bacon', amount: 50, unit: 'g', product: BACON }],
    });
    renderPage();
    await startAdjusting();
    fireEvent.change(screen.getByLabelText(t('amount.unit')), { target: { value: 'g' } });
    fireEvent.click(checkbox(/Bacon/));

    expect(await sentMeal()).toMatchObject({ portions_consumed: 1, measure_code: 'portion', measure_amount: null });
  });

  it('moves the tutorial forward once adjusting starts', async () => {
    const close = vi.fn();
    const { container } = renderPage(PLAN_PATH, { openTip: 'recipe-adjust', isSeen: () => false, close, reset: vi.fn() });
    await screen.findByRole('heading', { name: 'Scrambled eggs' });
    expect(container.querySelector('[data-feature-tip="recipe-adjust"]')).toBeTruthy();

    await startAdjusting();

    expect(close).toHaveBeenCalledWith('recipe-adjust');
    const target = container.querySelectorAll<HTMLElement>('[data-feature-tip="recipe-adjust-amount"]');
    expect(target).toHaveLength(1);
    expect(within(target[0]).getByRole('button', { name: amountOf('Bacon') })).toBeTruthy();
  });

  it('shows an ingredient without a product that can only be skipped', async () => {
    mocks.getRecipe.mockResolvedValue({ ...RECIPE, ingredients: [...RECIPE.ingredients, { id: 'i3', name: 'Salt', amount: 2, unit: 'g', product: null }] });
    renderPage();
    await startAdjusting();

    expect(checkbox(/Salt/).textContent).toContain(t('nutrients.noData'));
    expect(screen.queryByRole('button', { name: amountOf('Salt') })).toBeNull();
  });
});
