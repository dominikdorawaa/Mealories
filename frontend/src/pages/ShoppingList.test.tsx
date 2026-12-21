import { useSyncExternalStore } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { SHOPPING_GROUPED_STORAGE_KEY, ShoppingList } from './ShoppingList';
import { BOUGHT_DELAY_MS } from '../lib/useJustChecked';
import { DEPARTMENT_DELETE_DELAY_MS } from '../lib/useShoppingDepartments';
import { t } from '../i18n';
import { ApiError, api } from '../lib/apiClient';
import { ShoppingOutboxProvider } from '../lib/ShoppingOutboxProvider';
import { measure, withMeasures } from '../lib/measureFixtures';

const mocks = vi.hoisted(() => ({
  addPlanMeals: vi.fn(),
  refreshShoppingList: vi.fn(),
}));

vi.mock('../lib/shoppingFromPlan', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/shoppingFromPlan')>()),
  addPlanMealsToShoppingList: mocks.addPlanMeals,
}));

const MEALS = [
  { id: 'm1', meal_date: '2026-10-17', meal_type: 'breakfast', recipe: { id: 'r1' } },
  { id: 'm2', meal_date: '2026-10-17', meal_type: 'dinner', manual_name: 'Soup' },
];

const APP_DATA = {
  shoppingList: [] as unknown[],
  shoppingListRecipes: [] as unknown[],
  loading: false,
  loadFailed: { shoppingList: false, shoppingListRecipes: false },
  refreshShoppingList: mocks.refreshShoppingList,
  user: { userId: 'u1' },
  userMeals: MEALS,
  mealDays: { statusOf: () => 'loaded', load: vi.fn(), retry: vi.fn() },
  recipes: [{ id: 'r1', name: 'Omelette' }],
  profile: {
    meal_config: [
      { id: 'breakfast', name: 'Breakfast', icon: 'light_mode', visible: true },
      { id: 'dinner', name: 'Dinner', icon: 'restaurant', visible: true },
    ],
  },
};

const listListeners = new Set<() => void>();

vi.mock('../lib/AppDataContext', () => ({
  useAppData: () => {
    const shoppingList = useSyncExternalStore(
      listener => {
        listListeners.add(listener);
        return () => listListeners.delete(listener);
      },
      () => APP_DATA.shoppingList,
    );
    const setShoppingList = (next: unknown[] | ((items: unknown[]) => unknown[])) => {
      APP_DATA.shoppingList = typeof next === 'function' ? next(APP_DATA.shoppingList) : next;
      listListeners.forEach(listener => listener());
    };
    return { ...APP_DATA, shoppingList, setShoppingList };
  },
}));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/cart']}>
      <ShoppingOutboxProvider>
        <Routes>
          <Route path="/cart" element={<ShoppingList />} />
          <Route path="/recipe/:id" element={<p>Recipe page</p>} />
        </Routes>
      </ShoppingOutboxProvider>
    </MemoryRouter>
  );
}

const itemNames = () => screen.getAllByRole('checkbox').map(box => box.getAttribute('aria-label'));

const openBought = (count: number) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`${t('shopping.bought', { count }).replace(/[()]/g, '\\$&')}$`) }));

function removeFromSheet(name: string) {
  fireEvent.click(screen.getByRole('button', { name: t('shopping.moveItem', { name }) }));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: t('shopping.removeFromList') }));
}

function pickTodayAndConfirm() {
  fireEvent.click(screen.getByRole('button', { name: t('shopping.fromPlan') }));
  fireEvent.click(screen.getByRole('checkbox', { name: t('shopping.selectDay', { day: 'Dzisiaj' }) }));
  fireEvent.click(screen.getByRole('button', { name: t('shopping.addIngredients', { count: 2 }) }));
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(2026, 9, 17, 12));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mocks.addPlanMeals.mockReset().mockResolvedValue('added');
  mocks.refreshShoppingList.mockReset().mockResolvedValue(undefined);
  Element.prototype.scrollIntoView = vi.fn();
  vi.spyOn(api.shoppingList, 'getHistory').mockResolvedValue([]);
  vi.spyOn(api.shoppingList, 'getDepartments').mockResolvedValue({ custom: [], assignments: [] });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  APP_DATA.shoppingListRecipes = [];
  APP_DATA.shoppingList = [];
  APP_DATA.loading = false;
  APP_DATA.loadFailed = { shoppingList: false, shoppingListRecipes: false };
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('ShoppingList create from plan', () => {
  it('keeps creating from the plan next to clearing the list in the header', () => {
    renderPage();

    const header = screen.getByRole('heading', { level: 1 }).parentElement!;
    const buttons = within(header).getAllByRole('button').map(button => button.getAttribute('aria-label') ?? button.lastChild?.textContent);

    expect(buttons).toEqual([t('shopping.fromPlan'), t('shopping.clearConfirm')]);
  });

  it('adds the chosen plan meals, closes the picker and confirms briefly', async () => {
    renderPage();

    pickTodayAndConfirm();

    await waitFor(() => expect(screen.getByRole('status').textContent).toContain(t('shopping.ingredientsAdded')));
    expect(mocks.addPlanMeals).toHaveBeenCalledWith(MEALS);
    expect(mocks.refreshShoppingList).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();

    await act(async () => {});
    act(() => vi.advanceTimersByTime(3500));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it.each([
    ['no-recipes', 'shopping.noRecipesSelected'],
    ['no-ingredients', 'shopping.noIngredients'],
  ] as const)('explains in the picker when the result is %s', async (result, message) => {
    mocks.addPlanMeals.mockResolvedValue(result);
    renderPage();

    pickTodayAndConfirm();

    expect(await screen.findByText(t(message))).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(mocks.refreshShoppingList).not.toHaveBeenCalled();
  });

  it('keeps the added ingredients and closes the picker when reloading the list fails', async () => {
    mocks.refreshShoppingList.mockRejectedValue(new Error('offline'));
    renderPage();

    pickTodayAndConfirm();

    await waitFor(() => expect(screen.getByRole('status')).toBeTruthy());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mocks.addPlanMeals).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(console.error).toHaveBeenCalledWith('Error refreshing shopping list:', expect.any(Error)));
  });

  it('shows an error when saving fails and lets the user close the picker', async () => {
    mocks.addPlanMeals.mockRejectedValue(new Error('offline'));
    renderPage();

    pickTodayAndConfirm();

    expect(await screen.findByText(t('shopping.fromPlanFailed'))).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: t('shopping.close') }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: t('shopping.fromPlan') }));
    expect(screen.queryByText(t('shopping.fromPlanFailed'))).toBeNull();
  });

  it('points to both ways of filling an empty list', () => {
    renderPage();

    expect(screen.getByText(t('shopping.emptyHint'))).toBeTruthy();
    expect(screen.getByRole('searchbox', { name: t('shopping.addField') })).toBeTruthy();
  });
});

describe('ShoppingList by recipes', () => {
  it('shows the total amount of kitchen measures in the base unit', () => {
    APP_DATA.shoppingList = ['Olive oil', 'Milk', 'Flour'].map(name => ({ id: name, ingredient_name: name, quantity: 2, unit: 'tbsp', is_checked: false }));
    const oil = withMeasures({ unit: '100ml' }, measure('tbsp', 15));
    APP_DATA.shoppingListRecipes = [{
      id: 'r1', name: 'Omelette', portions: 2,
      ingredients: [
        { name: 'Olive oil', amount: 1, unit: 'tbsp', product: oil },
        { name: 'Milk', amount: 100, unit: 'ml', product: oil },
        { name: 'Flour', amount: 0.495, unit: 'cup' },
      ],
    }];
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: t('shopping.viewRecipes') }));

    expect(screen.getByText('2 łyżki (30 ml)')).toBeTruthy();
    expect(screen.getByText('200 ml')).toBeTruthy();
    expect(screen.getByText('1 szklanka')).toBeTruthy();
  });
});

describe('ShoppingList clearing', () => {
  it('asks before clearing the whole list and keeps it when cancelled', async () => {
    const clearAll = vi.spyOn(api.shoppingList, 'clearAll').mockResolvedValue(undefined as never);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: t('shopping.clearConfirm') }));
    const sheet = within(screen.getByRole('alertdialog', { name: t('shopping.clearQuestion') }));
    expect(sheet.getByText(t('shopping.clearText'))).toBeTruthy();
    fireEvent.click(sheet.getByRole('button', { name: t('common.cancel') }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(clearAll).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: t('shopping.clearConfirm') }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: t('shopping.clearConfirm') }));

    await waitFor(() => expect(mocks.refreshShoppingList).toHaveBeenCalled());
    expect(clearAll).toHaveBeenCalledOnce();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

const ITEMS = [
  { id: 's1', ingredient_name: 'Paper towels', quantity: 1, unit: 'pcs', is_checked: false },
  { id: 's2', ingredient_name: 'Quinoa', quantity: 500.4, unit: 'g', is_checked: false },
  { id: 's3', ingredient_name: 'Banana', quantity: 1.255, unit: 'pcs', is_checked: true },
];

describe('ShoppingList without device storage', () => {
  it('still groups by department and switches grouping when storage is blocked', () => {
    const getItem = Storage.prototype.getItem;
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key: string) {
      if (key === SHOPPING_GROUPED_STORAGE_KEY) throw new Error('blocked');
      return getItem.call(this, key);
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === SHOPPING_GROUPED_STORAGE_KEY) throw new Error('blocked');
      setItem.call(this, key, value);
    });
    APP_DATA.shoppingList = ITEMS;
    renderPage();
    const toggle = () => screen.getByRole('button', { name: t('shopping.groupByCategory') });

    expect(toggle().getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(toggle());
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
  });
});

describe('ShoppingList products', () => {
  beforeEach(() => {
    APP_DATA.shoppingList = ITEMS;
  });

  it('shows the tab title and the products grouped by department', () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: t('nav.shopping') })).toBeTruthy();
    expect(screen.getByRole('heading', { name: t('shopping.category.grains') })).toBeTruthy();
    expect(screen.getByRole('heading', { name: t('shopping.category.other') })).toBeTruthy();
    expect(screen.getByText('500 g')).toBeTruthy();
    openBought(1);
    expect(screen.getByText('1 ¼ pcs')).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: /Banana/ }) as HTMLInputElement).checked).toBe(true);
  });

  it('shows a product added by name alone without an amount', () => {
    APP_DATA.shoppingList = [{ id: 's4', ingredient_name: '2 kg potatoes', quantity: null, unit: null, is_checked: false }];
    renderPage();

    expect(screen.getByRole('listitem').textContent).toBe('2 kg potatoesmore_vert');
  });

  it('shows an amount without a unit', () => {
    APP_DATA.shoppingList = [{ id: 's5', ingredient_name: 'Lemons', quantity: 3, unit: null, is_checked: false }];
    renderPage();

    const row = within(screen.getByRole('listitem'));
    expect(row.getByText('Lemons')).toBeTruthy();
    expect(row.getByText('3')).toBeTruthy();
  });

  it('turns the departments off to keep server order and remembers the choice', () => {
    const { unmount } = renderPage();
    const toggle = () => screen.getByRole('button', { name: t('shopping.groupByCategory') });
    expect(toggle().getAttribute('aria-pressed')).toBe('true');
    expect(itemNames()).toEqual(['Quinoa', 'Paper towels']);
    fireEvent.click(toggle());

    expect(toggle().getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByRole('heading', { name: t('shopping.category.grains') })).toBeNull();
    expect(itemNames()).toEqual(['Paper towels', 'Quinoa']);
    expect(localStorage.getItem(SHOPPING_GROUPED_STORAGE_KEY)).toBe('0');

    unmount();
    renderPage();
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(toggle());
    expect(localStorage.getItem(SHOPPING_GROUPED_STORAGE_KEY)).toBe('1');
    expect(screen.getByRole('heading', { name: t('shopping.category.grains') })).toBeTruthy();
  });

  it('checks an item off, keeps it in place for a moment and then moves it to the bought ones', async () => {
    const toggleItem = vi.spyOn(api.shoppingList, 'toggleItem').mockResolvedValue(undefined as never);
    renderPage();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Quinoa' }));

    expect((screen.getByRole('checkbox', { name: 'Quinoa' }) as HTMLInputElement).checked).toBe(true);
    expect(itemNames()).toEqual(['Quinoa', 'Paper towels']);
    await waitFor(() => expect(mocks.refreshShoppingList).toHaveBeenCalledTimes(1));
    expect(toggleItem).toHaveBeenCalledWith('s2', true);

    act(() => vi.advanceTimersByTime(BOUGHT_DELAY_MS));
    expect(itemNames()).toEqual(['Paper towels']);
    openBought(2);
    expect(itemNames()).toEqual(['Paper towels', 'Quinoa', 'Banana']);
  });

  it('keeps an item in place when it is unchecked right away', async () => {
    vi.spyOn(api.shoppingList, 'toggleItem').mockResolvedValue(undefined as never);
    renderPage();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Quinoa' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Quinoa' }));
    await act(async () => {
      vi.advanceTimersByTime(BOUGHT_DELAY_MS);
    });

    expect((screen.getByRole('checkbox', { name: 'Quinoa' }) as HTMLInputElement).checked).toBe(false);
  });

  it('counts the full second again after a quick undo', async () => {
    vi.spyOn(api.shoppingList, 'toggleItem').mockResolvedValue(undefined as never);
    renderPage();
    const tap = () => fireEvent.click(screen.getByRole('checkbox', { name: 'Quinoa' }));

    tap();
    act(() => vi.advanceTimersByTime(BOUGHT_DELAY_MS - 600));
    tap();
    tap();
    act(() => vi.advanceTimersByTime(BOUGHT_DELAY_MS - 300));
    expect(itemNames()).toContain('Quinoa');

    await act(async () => {
      vi.advanceTimersByTime(BOUGHT_DELAY_MS);
    });
    expect(itemNames()).not.toContain('Quinoa');
  });

  it('says that everything is bought once nothing is left to buy', () => {
    APP_DATA.shoppingList = [ITEMS[2]];
    renderPage();

    expect(screen.getByText(t('shopping.allBought'))).toBeTruthy();
    expect(screen.queryByText(t('shopping.empty'))).toBeNull();
  });

  it('removes a single product and puts it back on undo', async () => {
    const remove = vi.spyOn(api.shoppingList, 'removeItems').mockResolvedValue(undefined);
    const addItem = vi.spyOn(api.shoppingList, 'addItem').mockResolvedValue({} as never);
    renderPage();

    removeFromSheet('Quinoa');

    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain(t('shopping.itemRemoved')));
    expect(remove).toHaveBeenCalledWith(['s2']);
    expect(itemNames()).toEqual(['Paper towels']);

    fireEvent.click(screen.getByRole('button', { name: t('plan.snackbar.undo') }));

    await waitFor(() => expect(addItem).toHaveBeenCalledWith({ ingredient_name: 'Quinoa', quantity: 500.4, unit: 'g', is_checked: false }));
    expect(screen.queryByRole('status')).toBeNull();
    await waitFor(() => expect(mocks.refreshShoppingList).toHaveBeenCalledTimes(2));
  });

  it('removes all bought products at once and puts them back on undo', async () => {
    APP_DATA.shoppingList = [...ITEMS, { id: 's4', ingredient_name: 'Tea', quantity: null, unit: null, is_checked: true }];
    const remove = vi.spyOn(api.shoppingList, 'removeItems').mockResolvedValue(undefined);
    const addItem = vi.spyOn(api.shoppingList, 'addItem').mockResolvedValue({} as never);
    renderPage();

    openBought(2);
    fireEvent.click(screen.getByRole('button', { name: t('shopping.removeBought') }));

    await waitFor(() => expect(screen.getByRole('status').textContent).toContain(t('shopping.boughtRemoved')));
    expect(remove).toHaveBeenCalledWith(['s3', 's4']);
    expect(itemNames()).toEqual(['Quinoa', 'Paper towels']);

    fireEvent.click(screen.getByRole('button', { name: t('plan.snackbar.undo') }));
    await waitFor(() => expect(addItem).toHaveBeenCalledTimes(2));
  });

  it('restores the item when removal fails and explains when undo fails', async () => {
    const remove = vi.spyOn(api.shoppingList, 'removeItems').mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    vi.spyOn(api.shoppingList, 'addItem').mockRejectedValue(new Error('offline'));
    mocks.refreshShoppingList.mockRejectedValue(new Error('offline'));
    renderPage();

    removeFromSheet('Paper towels');
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain(t('shopping.removeFailed')));
    expect(itemNames()).toEqual(['Quinoa', 'Paper towels']);
    expect(screen.queryByRole('button', { name: t('plan.snackbar.undo') })).toBeNull();
    expect(mocks.refreshShoppingList).not.toHaveBeenCalled();

    removeFromSheet('Paper towels');
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(2));
    fireEvent.click(await screen.findByRole('button', { name: t('plan.snackbar.undo') }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain(t('shopping.addFailed')));
  });

  it('dismisses an open undo snackbar when clearing and restores the list when clearing fails', async () => {
    vi.spyOn(api.shoppingList, 'removeItems').mockResolvedValue(undefined);
    vi.spyOn(api.shoppingList, 'clearAll').mockRejectedValue(new Error('offline'));
    renderPage();

    removeFromSheet('Quinoa');
    await waitFor(() => expect(screen.getByRole('button', { name: t('plan.snackbar.undo') })).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: t('shopping.clearConfirm') }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: t('shopping.clearConfirm') }));

    await waitFor(() => expect(screen.getByRole('status').textContent).toContain(t('shopping.clearFailed')));
    expect(screen.queryByRole('button', { name: t('plan.snackbar.undo') })).toBeNull();
    expect(screen.getByRole('checkbox', { name: /Paper towels/ })).toBeTruthy();
    expect(console.error).toHaveBeenCalledWith('Error clearing list:', expect.any(Error));
  });
});

describe('ShoppingList recipes view', () => {
  it('lists recipe ingredients, highlights calories in primary, ticks items on the list and opens the recipe', async () => {
    const toggleItem = vi.spyOn(api.shoppingList, 'toggleItem').mockResolvedValue(undefined as never);
    APP_DATA.shoppingList = ITEMS;
    APP_DATA.shoppingListRecipes = [
      { id: 'r1', name: 'Omelette', kcal: 610.4, portions: 2, servings: 2, isChanged: true, ingredients: [{ name: 'quinoa', amount: 250, unit: 'g' }, { name: 'Salt', amount: 1, unit: 'g' }] },
      { recipe: { id: 'r2', name: 'Soup' }, portions: 1, servings: 1, ingredients: [] },
    ];
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: t('shopping.viewRecipes') }));

    expect(screen.queryByRole('button', { name: t('shopping.groupByCategory') })).toBeNull();
    const kcalBadge = screen.getByText('610 kcal');
    expect(kcalBadge.className).toContain('text-primary');
    expect(kcalBadge.parentElement?.textContent).toBe(`${t('shopping.portions.few', { count: 2 })}, 610 kcal · ${t('plan.changedMeal')}`);
    expect(screen.getByText('0 kcal').parentElement?.textContent).toBe(`${t('shopping.portions.one', { count: 1 })}, 0 kcal`);
    expect(screen.getByText(t('shopping.noRecipeIngredients'))).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: /Salt/ })).toBeNull();
    expect(screen.queryByRole('button', { name: t('shopping.moveItem', { name: 'quinoa' }) })).toBeNull();
    expect(screen.queryByRole('searchbox', { name: t('shopping.addField') })).toBeNull();

    fireEvent.click(screen.getByRole('checkbox', { name: /quinoa/ }));
    await waitFor(() => expect(toggleItem).toHaveBeenCalledWith('s2', true));

    fireEvent.click(screen.getByRole('button', { name: /Soup/ }));
    expect(screen.getByText('Recipe page')).toBeTruthy();
  });

  it('drops a product removed from the list, then the whole recipe, and brings them back after undoing', async () => {
    vi.spyOn(api.shoppingList, 'removeItems').mockResolvedValue(undefined);
    vi.spyOn(api.shoppingList, 'addItem').mockImplementation(async () => {
      APP_DATA.shoppingList = ITEMS;
      listListeners.forEach(listener => listener());
      return {} as never;
    });
    APP_DATA.shoppingList = ITEMS;
    APP_DATA.shoppingListRecipes = [{ id: 'r1', name: 'Salad', portions: 1, servings: 1, ingredients: [{ name: 'quinoa', amount: 1, unit: 'g' }] }];
    renderPage();

    removeFromSheet('Quinoa');
    fireEvent.click(screen.getByRole('button', { name: t('shopping.viewRecipes') }));
    expect(screen.queryByText('Salad')).toBeNull();
    expect(screen.getByText(t('shopping.noSourceRecipes'))).toBeTruthy();

    fireEvent.click(await screen.findByRole('button', { name: t('plan.snackbar.undo') }));
    expect(await screen.findByRole('checkbox', { name: 'quinoa' })).toBeTruthy();
  });

  it('keeps recipe ingredients visible when the products could not be loaded', () => {
    APP_DATA.shoppingList = [];
    APP_DATA.loadFailed = { shoppingList: true, shoppingListRecipes: false };
    APP_DATA.shoppingListRecipes = [{ id: 'r1', name: 'Salad', portions: 1, servings: 1, ingredients: [{ name: 'quinoa', amount: 1, unit: 'g' }] }];
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: t('shopping.viewRecipes') }));

    expect((screen.getByRole('checkbox', { name: 'quinoa' }) as HTMLInputElement).disabled).toBe(true);
  });

  it('shows linked recipes or the empty recipes notice even when no products remain', () => {
    APP_DATA.shoppingList = [];
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: t('shopping.viewRecipes') }));

    expect(screen.getByText(t('shopping.noSourceRecipes'))).toBeTruthy();
  });
});

describe('ShoppingList renaming', () => {
  const groupNames = () => screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent);
  const sheet = () => within(screen.getByRole('dialog'));
  const edit = (from: string, to: string) => {
    fireEvent.click(screen.getByRole('button', { name: t('shopping.moveItem', { name: from }) }));
    fireEvent.change(sheet().getByLabelText(t('shopping.name')), { target: { value: to } });
  };
  const rename = (from: string, to: string) => {
    edit(from, to);
    fireEvent.submit(sheet().getByLabelText(t('shopping.name')));
  };
  const status = () => screen.getByRole('status').textContent;

  beforeEach(() => {
    APP_DATA.shoppingList = ITEMS.map(item => ({ ...item, is_checked: false }));
  });

  it('renames a product at once and brings the old name back on undo', async () => {
    const renameItem = vi.spyOn(api.shoppingList, 'renameItem').mockResolvedValue({} as never);
    renderPage();

    rename('Paper towels', 'Bread rolls (bułki)');

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Bread rolls (bułki)' })).toBeTruthy();
    expect(groupNames()).toContain(t('shopping.category.bakery'));
    await waitFor(() => expect(status()).toContain(t('shopping.renamed')));
    expect(renameItem).toHaveBeenCalledWith('s1', 'Bread rolls (bułki)', true);

    fireEvent.click(screen.getByRole('button', { name: t('plan.snackbar.undo') }));

    expect(screen.getByRole('checkbox', { name: 'Paper towels' })).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
    await waitFor(() => expect(renameItem).toHaveBeenLastCalledWith('s1', 'Paper towels', false));
  });

  it('puts the old name back when saving fails', async () => {
    vi.spyOn(api.shoppingList, 'renameItem').mockRejectedValue(new Error('offline'));
    renderPage();

    rename('Paper towels', 'Kitchen roll');

    await waitFor(() => expect(status()).toContain(t('shopping.renameFailed')));
    expect(screen.getByRole('checkbox', { name: 'Paper towels' })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'Kitchen roll' })).toBeNull();
  });

  it('keeps the remembered department under the new name', async () => {
    vi.mocked(api.shoppingList.getDepartments).mockResolvedValue({
      custom: [],
      assignments: [{ product_name: 'paper towels', department: 'bakery' }],
    });
    vi.spyOn(api.shoppingList, 'renameItem').mockReturnValue(new Promise(() => {}));
    renderPage();
    await waitFor(() => expect(groupNames()).toContain(t('shopping.category.bakery')));

    rename('Paper towels', 'Kitchen roll');

    expect(screen.getByRole('checkbox', { name: 'Kitchen roll' })).toBeTruthy();
    expect(groupNames()).toEqual([t('shopping.category.produce'), t('shopping.category.bakery'), t('shopping.category.grains')]);
  });

  it('saves the new name together with the picked department', async () => {
    const renameItem = vi.spyOn(api.shoppingList, 'renameItem').mockResolvedValue({} as never);
    const assign = vi.spyOn(api.shoppingList, 'assignDepartment').mockResolvedValue({
      custom: [],
      assignments: [{ product_name: 'kitchen roll', department: 'dairy' }],
    });
    renderPage();

    edit('Paper towels', 'Kitchen roll');
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.category.dairy') }));

    await waitFor(() => expect(status()).toContain(t('shopping.renamed')));
    expect(renameItem).toHaveBeenCalledWith('s1', 'Kitchen roll', true);
    expect(assign).toHaveBeenCalledWith({ product_name: 'Kitchen roll', department: 'dairy' });
  });

  it('assigns the picked department when the new name would be guessed elsewhere', async () => {
    const renameItem = vi.spyOn(api.shoppingList, 'renameItem').mockResolvedValue({} as never);
    const assign = vi.spyOn(api.shoppingList, 'assignDepartment').mockRejectedValue(new Error('offline'));
    renderPage();

    edit('Paper towels', 'Chleb');
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.category.other') }));

    await waitFor(() => expect(renameItem).toHaveBeenCalledWith('s1', 'Chleb', true));
    expect(assign).toHaveBeenCalledWith({ product_name: 'Chleb', department: 'other' });
    await waitFor(() => expect(mocks.refreshShoppingList).toHaveBeenCalled());
    expect(status()).toContain(t('shopping.moveFailed'));
  });

  it('only renames when the new name already belongs to the picked department', async () => {
    const renameItem = vi.spyOn(api.shoppingList, 'renameItem').mockResolvedValue({} as never);
    const assign = vi.spyOn(api.shoppingList, 'assignDepartment');
    renderPage();

    edit('Paper towels', 'Chleb');
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.category.bakery') }));

    await waitFor(() => expect(renameItem).toHaveBeenCalledWith('s1', 'Chleb', true));
    expect(assign).not.toHaveBeenCalled();
  });

  it('drops the department kept for the new name when saving fails', async () => {
    vi.mocked(api.shoppingList.getDepartments).mockResolvedValue({
      custom: [],
      assignments: [{ product_name: 'paper towels', department: 'bakery' }],
    });
    APP_DATA.shoppingList = [...ITEMS, { id: 's4', ingredient_name: 'Kitchen roll', quantity: 1, unit: 'pcs', is_checked: false }];
    vi.spyOn(api.shoppingList, 'renameItem').mockRejectedValue(new Error('offline'));
    renderPage();
    await waitFor(() => expect(groupNames()).toContain(t('shopping.category.bakery')));

    rename('Paper towels', 'Kitchen roll');
    expect(groupNames()).not.toContain(t('shopping.category.other'));

    await waitFor(() => expect(status()).toContain(t('shopping.renameFailed')));
    expect(groupNames()).toContain(t('shopping.category.other'));
  });

  it('renames a product that is still waiting to be saved', async () => {
    const addNewItems = vi.spyOn(api.shoppingList, 'addNewItems').mockRejectedValue(new TypeError('offline'));
    const renameItem = vi.spyOn(api.shoppingList, 'renameItem');
    vi.spyOn(api.shoppingList, 'removeItems').mockResolvedValue(undefined);
    renderPage();
    const field = screen.getByRole('searchbox', { name: t('shopping.addField') });
    fireEvent.change(field, { target: { value: 'mlik' } });
    fireEvent.submit(field);
    await screen.findByRole('img', { name: t('shopping.waiting') });

    rename('mlik', 'milk');

    expect(screen.getByRole('checkbox', { name: 'milk' })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'mlik' })).toBeNull();
    await waitFor(() => expect(addNewItems).toHaveBeenLastCalledWith([expect.objectContaining({ name: 'milk' })]), { timeout: 8000 });
    expect(renameItem).not.toHaveBeenCalled();
  });

  it('keeps a newer name when an older rename fails late', async () => {
    let failFirst!: () => void;
    vi.spyOn(api.shoppingList, 'renameItem')
      .mockImplementationOnce(() => new Promise((_, reject) => { failFirst = () => reject(new Error('offline')); }))
      .mockResolvedValueOnce({} as never);
    renderPage();

    rename('Paper towels', 'Kitchen roll');
    rename('Kitchen roll', 'Napkins');
    await waitFor(() => expect(status()).toContain(t('shopping.renamed')));
    failFirst();

    await waitFor(() => expect(status()).toContain(t('shopping.renameFailed')));
    expect(screen.getByRole('checkbox', { name: 'Napkins' })).toBeTruthy();
  });

  it('links a recipe ingredient to the product it came from when names repeat', async () => {
    const toggleItem = vi.spyOn(api.shoppingList, 'toggleItem').mockResolvedValue({} as never);
    APP_DATA.shoppingList = [
      { id: 'butter', ingredient_name: 'Milk', original_name: 'Butter', quantity: 1, unit: 'pcs', is_checked: false },
      { id: 'milk', ingredient_name: 'Milk', original_name: null, quantity: 1, unit: 'l', is_checked: false },
    ];
    APP_DATA.shoppingListRecipes = [{ id: 'r1', name: 'Cake', portions: 1, ingredients: [{ name: 'Milk', amount: 1, unit: 'l' }, { name: 'Butter', amount: 1, unit: 'pcs' }] }];
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: t('shopping.viewRecipes') }));

    fireEvent.click(screen.getByRole('checkbox', { name: 'Milk' }));
    expect(toggleItem).toHaveBeenLastCalledWith('milk', true);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Butter' }));
    await waitFor(() => expect(toggleItem).toHaveBeenLastCalledWith('butter', true));
    await waitFor(() => expect(mocks.refreshShoppingList).toHaveBeenCalled());
  });

  it('keeps a renamed product linked to its recipe ingredient, also after removing and undoing', async () => {
    vi.spyOn(api.shoppingList, 'renameItem').mockResolvedValue({} as never);
    vi.spyOn(api.shoppingList, 'removeItems').mockResolvedValue(undefined);
    const addItem = vi.spyOn(api.shoppingList, 'addItem').mockResolvedValue({} as never);
    const toggleItem = vi.spyOn(api.shoppingList, 'toggleItem').mockResolvedValue({} as never);
    APP_DATA.shoppingListRecipes = [{ id: 'r1', name: 'Salad', portions: 1, ingredients: [{ name: 'quinoa', amount: 1, unit: 'g' }] }];
    renderPage();

    rename('Quinoa', 'White quinoa');
    await waitFor(() => expect(status()).toContain(t('shopping.renamed')));
    fireEvent.click(screen.getByRole('button', { name: t('shopping.viewRecipes') }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'quinoa' }));
    await waitFor(() => expect(toggleItem).toHaveBeenCalledWith('s2', true));

    fireEvent.click(screen.getByRole('button', { name: t('shopping.viewProducts') }));
    act(() => vi.advanceTimersByTime(BOUGHT_DELAY_MS));
    openBought(1);
    removeFromSheet('White quinoa');
    await waitFor(() => expect(status()).toContain(t('shopping.itemRemoved')));
    fireEvent.click(screen.getByRole('button', { name: t('plan.snackbar.undo') }));

    await waitFor(() => expect(addItem).toHaveBeenCalledWith(expect.objectContaining({ ingredient_name: 'White quinoa', original_name: 'Quinoa' })));
  });
});

describe('ShoppingList departments', () => {
  const PET = { id: 'd1', name: 'Pet food' };
  const groupNames = () => screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent);
  const openMove = (name: string) => fireEvent.click(screen.getByRole('button', { name: t('shopping.moveItem', { name }) }));
  const sheet = () => within(screen.getByRole('dialog'));

  beforeEach(() => {
    APP_DATA.shoppingList = ITEMS.map(item => ({ ...item, is_checked: false }));
  });

  it('groups products by the remembered departments, including own ones', async () => {
    vi.mocked(api.shoppingList.getDepartments).mockResolvedValue({
      custom: [PET],
      assignments: [{ product_name: 'paper towels', department: 'd1' }, { product_name: 'banana', department: 'gone' }],
    });
    renderPage();

    await waitFor(() => expect(groupNames()).toEqual([t('shopping.category.produce'), t('shopping.category.grains'), 'Pet food']));
  });

  it('moves a product to another department and remembers it', async () => {
    const assign = vi.spyOn(api.shoppingList, 'assignDepartment').mockResolvedValue({
      custom: [],
      assignments: [{ product_name: 'paper towels', department: 'bakery' }],
    });
    renderPage();

    openMove('Paper towels');
    expect(sheet().getByRole('button', { name: t('shopping.category.other') }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.category.bakery') }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(groupNames()).toEqual([t('shopping.category.produce'), t('shopping.category.bakery'), t('shopping.category.grains')]);
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain(t('shopping.moved', { department: t('shopping.category.bakery') })));
    expect(assign).toHaveBeenCalledWith({ product_name: 'Paper towels', department: 'bakery' });
  });

  it('only closes the sheet when the current department is picked', () => {
    const assign = vi.spyOn(api.shoppingList, 'assignDepartment');
    renderPage();

    openMove('Paper towels');
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.category.other') }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(assign).not.toHaveBeenCalled();
  });

  it('creates an own department or reuses one with the same name', async () => {
    const assign = vi.spyOn(api.shoppingList, 'assignDepartment').mockResolvedValue({
      custom: [PET],
      assignments: [{ product_name: 'paper towels', department: 'd1' }],
    });
    renderPage();

    openMove('Paper towels');
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.newDepartment') }));
    fireEvent.change(sheet().getByLabelText(t('shopping.newDepartmentName')), { target: { value: 'Pet food' } });
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.newDepartmentAdd') }));

    await waitFor(() => expect(groupNames()).toContain('Pet food'));
    expect(assign).toHaveBeenCalledWith({ product_name: 'Paper towels', new_department_name: 'Pet food' });

    openMove('Quinoa');
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.newDepartment') }));
    fireEvent.change(sheet().getByLabelText(t('shopping.newDepartmentName')), { target: { value: ' pet FOOD ' } });
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.newDepartmentAdd') }));

    await waitFor(() => expect(assign).toHaveBeenLastCalledWith({ product_name: 'Quinoa', department: 'd1' }));
  });

  it('puts the product back when moving fails', async () => {
    vi.spyOn(api.shoppingList, 'assignDepartment').mockRejectedValue(new Error('offline'));
    renderPage();

    openMove('Paper towels');
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.category.dairy') }));

    await waitFor(() => expect(screen.getByRole('status').textContent).toContain(t('shopping.moveFailed')));
    expect(groupNames()).toEqual([t('shopping.category.produce'), t('shopping.category.grains'), t('shopping.category.other')]);
  });

  it('keeps the guessed departments when loading the remembered ones fails', async () => {
    vi.mocked(api.shoppingList.getDepartments).mockRejectedValue(new Error('offline'));
    renderPage();

    await waitFor(() => expect(console.error).toHaveBeenCalledWith('Error loading shopping departments:', expect.any(Error)));
    expect(groupNames()).toEqual([t('shopping.category.produce'), t('shopping.category.grains'), t('shopping.category.other')]);
  });

  it('does not let the first load undo a move made before it answered', async () => {
    let answerLoad!: (value: { custom: never[]; assignments: never[] }) => void;
    vi.mocked(api.shoppingList.getDepartments).mockImplementation(() => new Promise(resolve => { answerLoad = resolve; }));
    vi.spyOn(api.shoppingList, 'assignDepartment').mockResolvedValue({
      custom: [],
      assignments: [{ product_name: 'paper towels', department: 'dairy' }],
    });
    renderPage();

    openMove('Paper towels');
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.category.dairy') }));
    await act(async () => answerLoad({ custom: [], assignments: [] }));

    expect(groupNames()).toEqual([t('shopping.category.produce'), t('shopping.category.dairy'), t('shopping.category.grains')]);
  });

  it('puts back only the product whose move failed and keeps the newer move', async () => {
    let failFirst!: (reason?: unknown) => void;
    let answerSecond!: (value: { custom: never[]; assignments: { product_name: string; department: string }[] }) => void;
    vi.spyOn(api.shoppingList, 'assignDepartment')
      .mockImplementationOnce(() => new Promise((_, reject) => { failFirst = reject; }))
      .mockImplementationOnce(() => new Promise(resolve => { answerSecond = resolve; }));
    renderPage();
    await act(async () => {});

    openMove('Paper towels');
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.category.dairy') }));
    openMove('Quinoa');
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.category.bakery') }));

    await act(async () => failFirst(new Error('offline')));
    expect(groupNames()).toEqual([t('shopping.category.produce'), t('shopping.category.bakery'), t('shopping.category.other')]);

    await act(async () => answerSecond({
      custom: [],
      assignments: [{ product_name: 'quinoa', department: 'bakery' }],
    }));
    expect(groupNames()).toEqual([t('shopping.category.produce'), t('shopping.category.bakery'), t('shopping.category.other')]);
  });

  it('only closes the sheet when a new department is named like the current one', () => {
    const assign = vi.spyOn(api.shoppingList, 'assignDepartment');
    renderPage();

    openMove('Paper towels');
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.newDepartment') }));
    fireEvent.change(sheet().getByLabelText(t('shopping.newDepartmentName')), { target: { value: t('shopping.category.other') } });
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.newDepartmentAdd') }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(assign).not.toHaveBeenCalled();
  });

  it('deletes an own department after the undo time and puts its products back where they were guessed', async () => {
    vi.mocked(api.shoppingList.getDepartments).mockResolvedValue({
      custom: [PET],
      assignments: [{ product_name: 'paper towels', department: 'd1' }],
    });
    const remove = vi.spyOn(api.shoppingList, 'deleteDepartment').mockResolvedValue({ custom: [], assignments: [] });
    renderPage();
    await waitFor(() => expect(groupNames()).toContain('Pet food'));

    openMove('Paper towels');
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.deleteDepartment', { name: 'Pet food' }) }));

    expect(sheet().queryByRole('button', { name: 'Pet food' })).toBeNull();
    expect(sheet().getByRole('button', { name: t('shopping.category.other') }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('status').textContent).toContain(t('shopping.departmentDeleted'));
    expect(remove).not.toHaveBeenCalled();

    await act(async () => vi.advanceTimersByTime(DEPARTMENT_DELETE_DELAY_MS));

    expect(remove).toHaveBeenCalledWith('d1');
    expect(groupNames()).not.toContain('Pet food');
  });

  it('brings an own department back on undo without deleting it', async () => {
    vi.mocked(api.shoppingList.getDepartments).mockResolvedValue({
      custom: [PET],
      assignments: [{ product_name: 'paper towels', department: 'd1' }],
    });
    const remove = vi.spyOn(api.shoppingList, 'deleteDepartment');
    renderPage();
    await waitFor(() => expect(groupNames()).toContain('Pet food'));

    openMove('Paper towels');
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.deleteDepartment', { name: 'Pet food' }) }));
    fireEvent.click(screen.getByRole('button', { name: t('plan.snackbar.undo') }));
    await act(async () => vi.advanceTimersByTime(DEPARTMENT_DELETE_DELAY_MS));

    expect(remove).not.toHaveBeenCalled();
    expect(sheet().getByRole('button', { name: 'Pet food' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('keeps the own department when deleting it fails', async () => {
    vi.mocked(api.shoppingList.getDepartments).mockResolvedValue({
      custom: [PET],
      assignments: [{ product_name: 'paper towels', department: 'd1' }],
    });
    vi.spyOn(api.shoppingList, 'deleteDepartment').mockRejectedValue(new Error('offline'));
    renderPage();
    await waitFor(() => expect(groupNames()).toContain('Pet food'));

    openMove('Paper towels');
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.deleteDepartment', { name: 'Pet food' }) }));
    await act(async () => vi.advanceTimersByTime(DEPARTMENT_DELETE_DELAY_MS));

    expect(screen.getByRole('status').textContent).toContain(t('shopping.deleteDepartmentFailed'));
    expect(sheet().getByRole('button', { name: 'Pet food' })).toBeTruthy();
  });

  it('finishes a pending department delete when leaving the page', async () => {
    vi.mocked(api.shoppingList.getDepartments).mockResolvedValue({ custom: [PET], assignments: [] });
    const remove = vi.spyOn(api.shoppingList, 'deleteDepartment').mockRejectedValue(new Error('offline'));
    const { unmount } = renderPage();
    await act(async () => {});

    openMove('Paper towels');
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.deleteDepartment', { name: 'Pet food' }) }));
    unmount();

    expect(remove).toHaveBeenCalledWith('d1');
    await waitFor(() => expect(console.error).toHaveBeenCalledWith('Error deleting department:', expect.any(Error)));
  });

  it('reloads the departments when an older answer comes after a newer one', async () => {
    let answerFirst!: (value: { custom: never[]; assignments: { product_name: string; department: string }[] }) => void;
    vi.spyOn(api.shoppingList, 'assignDepartment')
      .mockImplementationOnce(() => new Promise(resolve => { answerFirst = resolve; }))
      .mockResolvedValueOnce({ custom: [], assignments: [{ product_name: 'quinoa', department: 'bakery' }] });
    renderPage();
    await act(async () => {});
    vi.mocked(api.shoppingList.getDepartments).mockResolvedValue({
      custom: [],
      assignments: [{ product_name: 'paper towels', department: 'dairy' }, { product_name: 'quinoa', department: 'bakery' }],
    });

    openMove('Paper towels');
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.category.dairy') }));
    openMove('Quinoa');
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.category.bakery') }));
    await act(async () => {});
    await act(async () => answerFirst({ custom: [], assignments: [{ product_name: 'paper towels', department: 'dairy' }] }));

    await waitFor(() => expect(groupNames()).toEqual([
      t('shopping.category.produce'),
      t('shopping.category.bakery'),
      t('shopping.category.dairy'),
    ]));
    expect(api.shoppingList.getDepartments).toHaveBeenCalledTimes(2);
  });

  it('closes the sheet from the close button', () => {
    renderPage();

    openMove('Paper towels');
    fireEvent.click(sheet().getByRole('button', { name: t('shopping.close') }));

    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('ShoppingList that could not be loaded', () => {
  it('offers a retry instead of an empty list and blocks clearing it', async () => {
    APP_DATA.loadFailed = { shoppingList: true, shoppingListRecipes: false };
    renderPage();

    expect(screen.getByRole('alert').textContent).toContain(t('loadFailed.shopping'));
    expect(screen.queryByText(t('shopping.empty'))).toBeNull();
    expect((screen.getByRole('button', { name: t('shopping.clearConfirm') }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: t('loadFailed.retry') }));

    await waitFor(() => expect(mocks.refreshShoppingList).toHaveBeenCalledOnce());
  });

  it('blocks opening the clear dialog until the list has loaded', () => {
    APP_DATA.loading = true;
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: t('shopping.clearConfirm') }));

    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it.each([
    { loading: true, failed: false },
    { loading: false, failed: true },
  ])('blocks confirming an open clear dialog when the list is not loaded %o', ({ loading, failed }) => {
    const clearAll = vi.spyOn(api.shoppingList, 'clearAll').mockResolvedValue(undefined as never);
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: t('shopping.clearConfirm') }));
    APP_DATA.loading = loading;
    APP_DATA.loadFailed = { shoppingList: failed, shoppingListRecipes: false };
    act(() => {
      APP_DATA.shoppingList = [];
      listListeners.forEach(listener => listener());
    });

    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: t('shopping.clearConfirm') }));

    expect(clearAll).not.toHaveBeenCalled();
  });

  it('keeps showing products when only the recipes of the list failed', () => {
    APP_DATA.loadFailed = { shoppingList: false, shoppingListRecipes: true };
    renderPage();
    expect(screen.queryByRole('alert')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: t('shopping.viewRecipes') }));

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByText(t('shopping.noSourceRecipes'))).toBeNull();
  });
});

describe('ShoppingList quick adding', () => {
  const field = () => screen.getByRole('searchbox', { name: t('shopping.addField') }) as HTMLInputElement;
  const saved = (id: string, name: string) => ({ id, ingredient_name: name, quantity: null, unit: null, is_checked: false });
  const highlighted = () =>
    [...document.querySelectorAll('[data-highlighted]')].map(row => row.querySelector('input')?.getAttribute('aria-label'));

  function type(text: string) {
    fireEvent.focus(field());
    fireEvent.change(field(), { target: { value: text } });
    fireEvent.submit(field());
  }

  beforeEach(() => {
    APP_DATA.shoppingList = ITEMS;
  });

  it('adds every name at once, highlights all of them and scrolls to the first', async () => {
    const addNewItems = vi.spyOn(api.shoppingList, 'addNewItems').mockResolvedValue([saved('n1', 'apples'), saved('n2', 'milk')] as never);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return (this.hasAttribute('data-add-bar') ? { top: 600, bottom: 700 } : { top: 5000, bottom: 5050 }) as DOMRect;
    });
    renderPage();

    type('apples, milk');

    expect(field().value).toBe('');
    expect(highlighted().sort()).toEqual(['apples', 'milk']);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('log').textContent).toBe(t('shopping.added', { names: 'apples, milk' }));
    expect(addNewItems.mock.calls[0][0].map(({ name }) => name)).toEqual(['apples', 'milk']);
    await waitFor(() => expect(APP_DATA.shoppingList).toHaveLength(5));
    expect(highlighted().sort()).toEqual(['apples', 'milk']);

    act(() => vi.advanceTimersByTime(1600));
    expect(highlighted()).toEqual([]);
  });

  it('highlights the item that is already listed and brings a bought one back', async () => {
    vi.spyOn(api.shoppingList, 'addNewItems').mockResolvedValue([ITEMS[1], { ...ITEMS[2], is_checked: false }] as never);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return (this.hasAttribute('data-add-bar') ? { top: 600, bottom: 700 } : { top: 100, bottom: 150 }) as DOMRect;
    });
    renderPage();

    type('quinoa, banana');

    expect(highlighted().sort()).toEqual(['Banana', 'Quinoa']);
    expect(itemNames()).toHaveLength(3);
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    await act(async () => {});
  });

  it('keeps unsaved items on the list, marks them and lets the user remove them', async () => {
    vi.spyOn(api.shoppingList, 'addNewItems').mockRejectedValue(new TypeError('offline'));
    vi.spyOn(api.shoppingList, 'removeItems').mockResolvedValue(undefined);
    renderPage();

    type('milk');

    expect(await screen.findByRole('img', { name: t('shopping.waiting') })).toBeTruthy();
    removeFromSheet('milk');
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain(t('shopping.itemRemoved')));
    expect(itemNames()).toEqual(['Quinoa', 'Paper towels']);

    fireEvent.click(screen.getByRole('button', { name: t('plan.snackbar.undo') }));
    expect(screen.getByRole('checkbox', { name: 'milk' })).toBeTruthy();
    await act(async () => {});
  });

  it('keeps unsaved check marks and names when removing or clearing fails', async () => {
    vi.spyOn(api.shoppingList, 'addNewItems').mockRejectedValue(new TypeError('offline'));
    vi.spyOn(api.shoppingList, 'toggleItem').mockRejectedValue(new TypeError('offline'));
    vi.spyOn(api.shoppingList, 'removeItems').mockRejectedValue(new TypeError('offline'));
    vi.spyOn(api.shoppingList, 'clearAll').mockRejectedValue(new TypeError('offline'));
    renderPage();
    type('milk');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Quinoa' }));
    act(() => vi.advanceTimersByTime(BOUGHT_DELAY_MS));
    openBought(2);

    fireEvent.click(screen.getByRole('button', { name: t('shopping.removeBought') }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain(t('shopping.removeFailed')));
    expect((screen.getByRole('checkbox', { name: 'Quinoa' }) as HTMLInputElement).checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: t('shopping.clearConfirm') }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: t('shopping.clearConfirm') }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain(t('shopping.clearFailed')));
    expect((screen.getByRole('checkbox', { name: 'Quinoa' }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole('checkbox', { name: 'milk' })).toBeTruthy();
  });

  it('says when the server does not accept a name', async () => {
    vi.spyOn(api.shoppingList, 'addNewItems').mockRejectedValue(new ApiError('Invalid', 400));
    renderPage();

    type('milk');

    await waitFor(() => expect(screen.getByRole('status').textContent).toContain(t('shopping.saveFailed')));
    expect(itemNames()).toEqual(['Quinoa', 'Paper towels']);
  });

  it('suggests remembered names and stops suggesting a chosen one', async () => {
    vi.mocked(api.shoppingList.getHistory).mockResolvedValue([{ name: 'Milk', times_added: 3 }, { name: 'Quinoa', times_added: 2 }]);
    const forget = vi.spyOn(api.shoppingList, 'stopSuggesting').mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    renderPage();
    await act(async () => {});
    fireEvent.focus(field());
    const suggestions = () => screen.queryByRole('list', { name: t('shopping.suggestions') })?.textContent ?? '';
    const stopSuggesting = () => {
      fireEvent.contextMenu(screen.getByRole('button', { name: 'Milk' }));
      fireEvent.click(screen.getByRole('button', { name: t('shopping.stopSuggestingName', { name: 'Milk' }) }));
    };

    expect(suggestions()).toContain('Milk');
    expect(suggestions()).not.toContain('Quinoa');
    stopSuggesting();
    expect(suggestions()).toBe('');
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain(t('shopping.forgetFailed')));
    expect(suggestions()).toContain('Milk');

    stopSuggesting();
    await act(async () => {});
    expect(suggestions()).toBe('');
    expect(forget).toHaveBeenCalledTimes(2);
  });

  it('keeps names added before the history has loaded', async () => {
    let finish!: (entries: { name: string; times_added: number }[]) => void;
    vi.mocked(api.shoppingList.getHistory).mockReturnValue(new Promise(resolve => { finish = resolve; }));
    vi.spyOn(api.shoppingList, 'addNewItems').mockReturnValue(new Promise(() => {}));
    renderPage();
    type('tea');

    await act(async () => finish([{ name: 'Milk', times_added: 3 }]));

    expect(JSON.parse(localStorage.getItem('mp_shopping_history_u1')!)).toEqual([{ name: 'Milk', times_added: 3 }, { name: 'tea', times_added: 1 }]);
  });

  it('suggests the names remembered on the device when loading them fails', async () => {
    localStorage.setItem('mp_shopping_history_u1', JSON.stringify([{ name: 'Milk', times_added: 3 }]));
    vi.mocked(api.shoppingList.getHistory).mockRejectedValue(new Error('offline'));
    renderPage();
    await act(async () => {});

    fireEvent.focus(field());

    expect(screen.getByRole('list', { name: t('shopping.suggestions') }).textContent).toContain('Milk');
  });
});
