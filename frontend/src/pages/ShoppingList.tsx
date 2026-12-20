import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/apiClient';
import { useAppData } from '../lib/AppDataContext';
import { LoadFailed } from '../components/LoadFailed';
import { BottomNav } from '../components/BottomNav';
import { RecipeCoverImage } from '../components/RecipeCoverImage';
import { recipeCoverImage, type RecipeImageInput } from '../lib/recipeImage';
import { ShoppingFromPlanPicker } from '../components/ShoppingFromPlanPicker';
import { ShoppingAddBar } from '../components/ShoppingAddBar';
import { ShoppingItemRow } from '../components/ShoppingItemRow';
import { ShoppingDepartmentSheet } from '../components/ShoppingDepartmentSheet';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { UndoSnackbar } from '../components/UndoSnackbar';
import { useShoppingDepartments, type DepartmentMove } from '../lib/useShoppingDepartments';
import { useJustChecked } from '../lib/useJustChecked';
import { useShoppingHistory } from '../lib/useShoppingHistory';
import { useShoppingOutbox } from '../lib/useShoppingOutbox';
import { useSavedFood } from '../lib/savedFood';
import { findShoppingItem, pendingOf, withPendingShopping, type PendingShopping, type ShoppingItem, type ShownShoppingItem } from '../lib/shoppingOutbox';
import { pluralForm, t } from '../i18n';
import { ingredientBaseAmountLabel, ingredientUnitLabel } from '../lib/recipeIngredient';
import { profileMealTypes } from '../lib/mealTypes';
import { addPlanMealsToShoppingList, type PlanMeal, type ShoppingFromPlanResult } from '../lib/shoppingFromPlan';
import {
  findShoppingDepartmentByLabel,
  formatShoppingAmount,
  groupByShoppingCategory,
  normalizeProductName,
  shoppingDepartmentId,
  shoppingDepartmentList,
  withRenamedProduct,
} from '../lib/shoppingCategories';

const SUCCESS_TOAST_MS = 3500;
const HIGHLIGHT_MS = 1600;
const ABOVE_ADD_BAR = 'pb-[calc(10.5rem+env(safe-area-inset-bottom))] has-[[data-suggesting]]:pb-[19rem] [--snackbar-bottom:9.5rem] has-[[data-suggesting]]:[--snackbar-bottom:18rem]';
export const SHOPPING_GROUPED_STORAGE_KEY = 'mp_shopping_grouped';

const FROM_PLAN_MESSAGES: Record<Exclude<ShoppingFromPlanResult, 'added'>, Parameters<typeof t>[0]> = {
  'no-recipes': 'shopping.noRecipesSelected',
  'no-ingredients': 'shopping.noIngredients',
};

function shoppingItemAmount({ quantity, unit }: ShoppingItem): string | undefined {
  if (quantity == null) return undefined;
  return `${formatShoppingAmount(quantity, unit)} ${unit ?? ''}`.trim();
}

type IngredientAmount = Parameters<typeof ingredientBaseAmountLabel>[0];

interface SourceIngredient {
  name: string;
  amount: number | string;
  unit: IngredientAmount['unit'];
  product?: IngredientAmount['product'];
}

interface SourceRecipe {
  id: string;
  name: string;
  kcal?: number | string | null;
  images?: (RecipeImageInput | null)[] | null;
  portions: number;
  servings: number;
  isChanged?: boolean;
  ingredients?: SourceIngredient[];
  recipe?: SourceRecipe;
}

type Snackbar = { id: number; message: string; onUndo?: () => void; durationMs?: number };

const CARD = 'bg-surface-container-low rounded-2xl px-4 overflow-hidden';
const PILL = 'h-[34px] px-3.5 rounded-full text-[13px] font-semibold transition-colors';

function readGrouped(): boolean {
  try {
    return localStorage.getItem(SHOPPING_GROUPED_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

function writeGrouped(grouped: boolean) {
  try {
    localStorage.setItem(SHOPPING_GROUPED_STORAGE_KEY, grouped ? '1' : '0');
  } catch {
    return;
  }
}

function withRestored(current: ShoppingItem[], previous: ShoppingItem[], removed: ShoppingItem[]): ShoppingItem[] {
  const expected = new Set([...current, ...removed].map(item => item.id));
  const known = new Set(previous.map(item => item.id));
  return [...previous.filter(item => expected.has(item.id)), ...current.filter(item => !known.has(item.id))];
}

function scrollToHighlighted() {
  const rows = [...document.querySelectorAll('[data-highlighted]')];
  const visibleBottom = document.querySelector('[data-add-bar]')?.getBoundingClientRect().top ?? window.innerHeight;
  const hidden = rows.some(row => {
    const { top, bottom } = row.getBoundingClientRect();
    return top < 0 || bottom > visibleBottom;
  });
  if (hidden) rows[0].scrollIntoView({ block: 'center' });
}

function findByRecipeIngredient(items: ShoppingItem[], name: string): ShoppingItem | undefined {
  const wanted = (name || '').toLowerCase();
  return items.find(item => (item.original_name ?? item.ingredient_name ?? '').toLowerCase() === wanted)
    ?? items.find(item => item.ingredient_name?.toLowerCase() === wanted);
}

export function ShoppingList() {
  const navigate = useNavigate();
  const { shoppingList, shoppingListRecipes, loading, loadFailed, refreshShoppingList, setShoppingList, userMeals, recipes, profile, user } = useAppData();
  const outbox = useShoppingOutbox();
  const { savedProducts, ownProducts } = useSavedFood();
  const items: ShownShoppingItem[] = withPendingShopping(shoppingList || [], outbox.pending);
  const listedRecipes = (shoppingListRecipes as SourceRecipe[]).map(recipe => ({
    recipe,
    ingredients: (recipe.ingredients ?? []).flatMap(ingredient => {
      const shopItem = findByRecipeIngredient(items, ingredient.name);
      return shopItem || loadFailed.shoppingList ? [{ ingredient, shopItem }] : [];
    }),
  })).filter(({ recipe, ingredients }) => ingredients.length > 0 || !recipe.ingredients?.length);
  const [activeTab, setActiveTab] = useState<'products' | 'recipes'>('products');
  const tabFailed = activeTab === 'products' ? loadFailed.shoppingList : loadFailed.shoppingListRecipes;
  const canClear = !loading && !loadFailed.shoppingList;
  const [grouped, setGrouped] = useState(readGrouped);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showBought, setShowBought] = useState(false);
  const { justChecked, keepInPlace, forget: forgetJustChecked } = useJustChecked();
  const [highlighted, setHighlighted] = useState<string[]>([]);
  const [showFromPlan, setShowFromPlan] = useState(false);
  const [fromPlanSubmitting, setFromPlanSubmitting] = useState(false);
  const [fromPlanError, setFromPlanError] = useState<string | null>(null);
  const [snackbar, setSnackbar] = useState<Snackbar | null>(null);
  const pendingMutations = useRef(0);
  const [movingItem, setMovingItem] = useState<ShoppingItem | null>(null);

  const showSnackbar = (message: string, onUndo?: () => void) =>
    setSnackbar(previous => ({ id: (previous?.id ?? 0) + 1, message, onUndo, durationMs: onUndo ? undefined : SUCCESS_TOAST_MS }));

  const { departments, move, remove, copyDepartmentToNewName } = useShoppingDepartments({
    onMoved: label => showSnackbar(t('shopping.moved', { department: label })),
    onMoveFailed: () => showSnackbar(t('shopping.moveFailed')),
    onDeleted: undo => showSnackbar(t('shopping.departmentDeleted'), () => {
      setSnackbar(null);
      undo();
    }),
    onDeleteFailed: () => showSnackbar(t('shopping.deleteDepartmentFailed')),
  });
  const closeSnackbar = useCallback(() => setSnackbar(null), []);
  const { history, remember, stopSuggesting } = useShoppingHistory(user?.userId ?? null, () => showSnackbar(t('shopping.forgetFailed')));

  const { onRejected } = outbox;
  useEffect(() => onRejected(() => showSnackbar(t('shopping.saveFailed'))), [onRejected]);

  useEffect(() => {
    if (highlighted.length === 0) return;
    scrollToHighlighted();
    const timer = window.setTimeout(() => setHighlighted([]), HIGHLIGHT_MS);
    return () => window.clearTimeout(timer);
  }, [highlighted]);

  const runMutation = async (action: () => Promise<void>, label: string, onFailure: () => void) => {
    pendingMutations.current += 1;
    try {
      await action();
    } catch (err) {
      console.error(label, err);
      onFailure();
      return;
    } finally {
      pendingMutations.current -= 1;
    }
    if (pendingMutations.current === 0) {
      await refreshShoppingList().catch(err => console.error('Error refreshing shopping list:', err));
    }
  };

  const toggleGrouped = () => {
    const next = !grouped;
    setGrouped(next);
    writeGrouped(next);
  };

  const addNames = (names: string[]) => {
    outbox.add(names, items);
    remember(names);
    setHighlighted(names.map(normalizeProductName));
  };

  const toggleCheck = (id: string, currentStatus: boolean) => {
    outbox.check(id, !currentStatus);
    if (currentStatus) forgetJustChecked(id);
    else keepInPlace(id);
  };

  const latestItem = (opened: ShownShoppingItem) => items.find(item => item.id === outbox.resolveId(opened.id)) ?? opened;

  const removeItems = (opened: ShownShoppingItem[], message: string) => {
    setMovingItem(null);
    const removed = opened.map(latestItem);
    const unsavedIds = new Set(removed.map(item => item.id).filter(outbox.isUnsaved));
    const saved = removed.filter(item => !unsavedIds.has(item.id));
    const ids = saved.map(item => item.id);
    const previous: ShoppingItem[] = shoppingList;
    const discarded = outbox.discard(removed);
    setShoppingList((current: ShoppingItem[]) => current.filter(item => !ids.includes(item.id)));
    return runMutation(
      async () => {
        if (ids.length > 0) await api.shoppingList.removeItems(ids);
        showSnackbar(message, () => restoreItems(saved, pendingOf(discarded, unsavedIds)));
      },
      'Error removing item:',
      () => {
        setShoppingList((current: ShoppingItem[]) => withRestored(current, previous, saved));
        outbox.restore(discarded);
        showSnackbar(t('shopping.removeFailed'));
      },
    );
  };

  const restoreItems = (saved: ShoppingItem[], unsaved: PendingShopping) => {
    setSnackbar(null);
    outbox.restore(unsaved);
    return runMutation(
      async () => {
        const results = await Promise.allSettled(saved.map(item => api.shoppingList.addItem({
          ingredient_name: item.ingredient_name,
          original_name: item.original_name,
          quantity: item.quantity,
          unit: item.unit,
          is_checked: !!item.is_checked,
        })));
        if (results.some(result => result.status === 'rejected')) showSnackbar(t('shopping.addFailed'));
      },
      'Error restoring item:',
      () => showSnackbar(t('shopping.addFailed')),
    );
  };

  const replaceName = (from: ShoppingItem, to: ShoppingItem) =>
    setShoppingList((prev: ShoppingItem[]) =>
      prev.map(item => (item.id === from.id && item.ingredient_name === from.ingredient_name
        ? { ...item, ingredient_name: to.ingredient_name, original_name: to.original_name }
        : item)),
    );

  const saveName = (from: ShoppingItem, to: ShoppingItem, request: Promise<unknown>, onSaved?: () => void) => {
    replaceName(from, to);
    return runMutation(
      async () => {
        await request;
        onSaved?.();
      },
      'Error renaming item:',
      () => {
        replaceName(to, from);
        showSnackbar(t('shopping.renameFailed'));
      },
    );
  };

  const renameItem = (opened: ShoppingItem, name: string, moving = Promise.resolve(true)) => {
    setMovingItem(null);
    if (name === opened.ingredient_name) return;
    const item = latestItem(opened);
    if (outbox.isUnsaved(item.id)) {
      outbox.rename(item.id, name);
      return;
    }
    const renamed = { ...item, ingredient_name: name, original_name: item.original_name ?? item.ingredient_name };
    const request = api.shoppingList.renameItem(item.id, name, true);
    const undo = () => {
      setSnackbar(null);
      void saveName(renamed, item, api.shoppingList.renameItem(item.id, item.ingredient_name, false));
    };
    void copyDepartmentToNewName(item.ingredient_name, name, request);
    void saveName(item, renamed, moving.then(() => request), async () => {
      if (await moving) showSnackbar(t('shopping.renamed'), undo);
    });
  };

  const saveDepartment = (item: ShoppingItem, request: DepartmentMove, label: string, name: string) => {
    const moving = move(name, request, label);
    renameItem(item, name, moving);
  };

  const pickDepartment = (item: ShoppingItem, departmentId: string, name: string) => {
    if (departmentId === shoppingDepartmentId(name, withRenamedProduct(departments, item.ingredient_name, name))) {
      renameItem(item, name);
      return;
    }
    const target = shoppingDepartmentList(departments).find(department => department.id === departmentId);
    if (!target) {
      setMovingItem(null);
      return;
    }
    saveDepartment(item, { department: departmentId }, target.label, name);
  };

  const createDepartment = (item: ShoppingItem, departmentName: string, name: string) => {
    const existing = findShoppingDepartmentByLabel(departmentName, departments);
    if (existing) {
      pickDepartment(item, existing.id, name);
      return;
    }
    saveDepartment(item, { new_department_name: departmentName }, departmentName, name);
  };

  const openFromPlan = () => {
    setFromPlanError(null);
    setShowFromPlan(true);
  };

  const closeFromPlan = useCallback(() => setShowFromPlan(false), []);

  const handleAddFromPlan = async (meals: PlanMeal[]) => {
    setFromPlanError(null);
    setFromPlanSubmitting(true);
    try {
      const result = await addPlanMealsToShoppingList(meals);
      if (result !== 'added') {
        setFromPlanError(t(FROM_PLAN_MESSAGES[result]));
        return;
      }
    } catch (err) {
      console.error('Error generating shopping list:', err);
      setFromPlanError(t('shopping.fromPlanFailed'));
      return;
    } finally {
      setFromPlanSubmitting(false);
    }
    setShowFromPlan(false);
    showSnackbar(t('shopping.ingredientsAdded'));
    await refreshShoppingList().catch(err => console.error('Error refreshing shopping list:', err));
  };

  const clearList = () => {
    const previous: ShoppingItem[] = shoppingList;
    const discarded = outbox.clear();
    setShowConfirm(false);
    setSnackbar(current => (current?.onUndo ? null : current));
    setShoppingList([]);
    return runMutation(
      async () => {
        await api.shoppingList.clearAll();
      },
      'Error clearing list:',
      () => {
        setShoppingList((prev: ShoppingItem[]) => (prev.length === 0 ? previous : prev));
        outbox.restore(discarded);
        showSnackbar(t('shopping.clearFailed'));
      },
    );
  };

  const isJustChecked = (item: ShoppingItem) => justChecked.some(id => outbox.resolveId(id) === item.id);
  const boughtItems = items.filter(item => item.is_checked && !isJustChecked(item));
  const openItems = items.filter(item => !boughtItems.includes(item));
  const groups = groupByShoppingCategory(openItems, departments);
  const misplacedItem = grouped ? groups.find(group => group.department.id === 'other')?.items[0] : undefined;
  const highlightedIds = highlighted.map(name => findShoppingItem(openItems, name)?.id);
  const productNames = [...(savedProducts ?? []), ...(ownProducts ?? [])].map(product => product.name);

  const itemRow = (item: ShownShoppingItem) => (
    <ShoppingItemRow
      key={item.id}
      name={item.ingredient_name}
      amount={shoppingItemAmount(item)}
      checked={!!item.is_checked}
      onToggle={() => toggleCheck(item.id, !!item.is_checked)}
      waiting={item.unsaved && outbox.stalled}
      highlighted={highlightedIds.includes(item.id)}
      tip={item.id === misplacedItem?.id ? 'shopping-department' : undefined}
      onOpen={() => setMovingItem(item)}
    />
  );

  const recipeAmount = (ingredient: SourceIngredient, portions: number) => {
    const amount = Number(ingredient.amount) * portions;
    const base = ingredientBaseAmountLabel({ amount, unit: ingredient.unit, product: ingredient.product });
    return `${formatShoppingAmount(amount, ingredient.unit)} ${ingredientUnitLabel(ingredient.unit, amount, ingredient.product)}${base ? ` (${base})` : ''}`;
  };

  const showAddBar = activeTab === 'products' && !tabFailed;

  return (
    <div className={`bg-surface font-body text-on-surface min-h-dvh ${showAddBar ? ABOVE_ADD_BAR : 'pb-bottom-nav'}`}>
      <main className="pt-[calc(1rem+env(safe-area-inset-top))] max-w-xl mx-auto px-4">
        <div className="flex flex-wrap items-center gap-2.5 pl-1 pb-3">
          <h1 className="flex-1 font-headline font-extrabold text-xl tracking-tight text-on-surface">{t('nav.shopping')}</h1>
          <div className="ml-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={openFromPlan}
              className="h-10 -my-1 pl-3 pr-4 shrink-0 rounded-full bg-primary text-on-primary flex items-center gap-1.5 font-bold text-sm active:scale-95 transition-transform"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[20px]">event_note</span>
              {t('shopping.fromPlan')}
            </button>
            <button
              type="button"
              onClick={() => setShowConfirm(true)}
              disabled={!canClear}
              aria-label={t('shopping.clearConfirm')}
              className="w-10 h-10 -my-1 shrink-0 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high active:scale-95 transition-colors disabled:opacity-40"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[22px]">delete_sweep</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 mb-4">
          {(['products', 'recipes'] as const).map(tab => (
            <button
              key={tab}
              type="button"
              aria-pressed={activeTab === tab}
              onClick={() => setActiveTab(tab)}
              className={`${PILL} ${activeTab === tab ? 'bg-surface-container-high text-on-surface' : 'bg-surface-container-low text-on-surface-variant'}`}
            >
              {t(tab === 'products' ? 'shopping.viewProducts' : 'shopping.viewRecipes')}
            </button>
          ))}
          {activeTab === 'products' && (
            <button
              type="button"
              aria-pressed={grouped}
              aria-label={t('shopping.groupByCategory')}
              onClick={toggleGrouped}
              className={`ml-auto w-10 h-10 -my-1 rounded-full flex items-center justify-center active:scale-95 transition-colors ${grouped ? 'bg-primary/15 text-primary' : 'text-on-surface-variant hover:bg-surface-container-high'}`}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[21px]">shelves</span>
            </button>
          )}
        </div>

        {tabFailed ? (
          <LoadFailed title={t('loadFailed.shopping')} onRetry={refreshShoppingList} />
        ) : activeTab === 'products' ? (
          <>
            {openItems.length === 0 ? (
              <div className="py-12 px-6 text-center">
                <p className="font-headline font-extrabold text-base tracking-tight text-on-surface">{t(boughtItems.length > 0 ? 'shopping.allBought' : 'shopping.empty')}</p>
                <p className="mt-1.5 text-sm text-on-surface-variant text-balance">{t(boughtItems.length > 0 ? 'shopping.allBoughtHint' : 'shopping.emptyHint')}</p>
              </div>
            ) : grouped ? (
              <div className="flex flex-col gap-4">
                {groups.map(group => (
                  <section key={group.department.id}>
                    <div className="flex items-baseline gap-2 px-1 pb-1.5">
                      <h2 className="flex-1 min-w-0 font-headline font-extrabold text-[15px] tracking-tight text-on-surface">{group.department.label}</h2>
                      <span className="text-[12.5px] text-on-surface-variant tabular-nums">{group.items.length}</span>
                    </div>
                    <ul className={CARD}>{group.items.map(itemRow)}</ul>
                  </section>
                ))}
              </div>
            ) : (
              <ul className={CARD}>{openItems.map(itemRow)}</ul>
            )}
            {boughtItems.length > 0 && (
              <section className="mt-4">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    aria-expanded={showBought}
                    onClick={() => setShowBought(!showBought)}
                    className="flex-1 min-w-0 min-h-12 px-1 flex items-center gap-1.5 text-left text-sm font-semibold text-on-surface-variant"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[22px]">{showBought ? 'expand_less' : 'expand_more'}</span>
                    {t('shopping.bought', { count: boughtItems.length })}
                  </button>
                  {showBought && (
                    <button
                      type="button"
                      onClick={() => removeItems(boughtItems, t('shopping.boughtRemoved'))}
                      className="min-h-11 px-2 shrink-0 text-[13px] font-semibold text-primary active:opacity-70"
                    >
                      {t('shopping.removeBought')}
                    </button>
                  )}
                </div>
                {showBought && <ul className={CARD}>{boughtItems.map(itemRow)}</ul>}
              </section>
            )}
          </>
        ) : (
          <div className="flex flex-col gap-5">
            {listedRecipes.map(({ recipe: r, ingredients }, idx) => {
              const recipe = r.recipe ?? r;
              const kcal = Math.round(Number(recipe.kcal) || 0);
              return (
                <section key={`${recipe.id}-${idx}`}>
                  <button
                    type="button"
                    onClick={() => navigate(`/recipe/${recipe.id}`)}
                    className="w-full flex items-center gap-3 px-1 pb-2.5 text-left active:opacity-70 transition-opacity"
                  >
                    <span className="block w-12 h-12 shrink-0 rounded-xl overflow-hidden bg-surface-container-high">
                      <RecipeCoverImage image={recipeCoverImage(recipe)} alt="" className="w-full h-full" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-headline font-extrabold text-[15px] leading-tight tracking-tight text-on-surface line-clamp-2">{recipe.name}</span>
                      <span className="block mt-0.5 text-[12.5px] text-on-surface-variant tabular-nums">
                        {t(`shopping.portions.${pluralForm(r.servings)}`, { count: r.servings })},{' '}
                        <span className="font-semibold text-primary">{kcal} kcal</span>
                        {r.isChanged && ` · ${t('plan.changedMeal')}`}
                      </span>
                    </span>
                    <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-on-surface-variant">chevron_right</span>
                  </button>
                  {ingredients.length > 0 ? (
                    <ul className={CARD}>
                      {ingredients.map(({ ingredient, shopItem }, i) => (
                        <ShoppingItemRow
                          key={i}
                          name={ingredient.name}
                          amount={recipeAmount(ingredient, r.portions)}
                          checked={!!shopItem?.is_checked}
                          disabled={!shopItem}
                          onToggle={() => shopItem && toggleCheck(shopItem.id, !!shopItem.is_checked)}
                        />
                      ))}
                    </ul>
                  ) : (
                    <p className="px-1 text-sm text-on-surface-variant">{t('shopping.noRecipeIngredients')}</p>
                  )}
                </section>
              );
            })}
            {listedRecipes.length === 0 && (
              <p className="pt-12 px-6 text-center text-sm text-on-surface-variant">{t('shopping.noSourceRecipes')}</p>
            )}
          </div>
        )}
      </main>

      <p role="log" className="sr-only">{highlighted.length > 0 && t('shopping.added', { names: highlighted.join(', ') })}</p>
      {showAddBar && (
        <ShoppingAddBar
          history={history}
          products={productNames}
          listed={openItems.map(item => item.ingredient_name)}
          onAdd={addNames}
          onStopSuggesting={stopSuggesting}
        />
      )}
      <BottomNav />

      {snackbar && (
        <UndoSnackbar
          key={snackbar.id}
          message={snackbar.message}
          onUndo={snackbar.onUndo}
          onClose={closeSnackbar}
          durationMs={snackbar.durationMs}
        />
      )}

      {showFromPlan && (
        <ShoppingFromPlanPicker
          meals={userMeals}
          recipes={recipes}
          mealTypes={profileMealTypes(profile)}
          submitting={fromPlanSubmitting}
          error={fromPlanError}
          onConfirm={handleAddFromPlan}
          onClose={closeFromPlan}
        />
      )}

      {movingItem && (
        <ShoppingDepartmentSheet
          productName={movingItem.ingredient_name}
          current={shoppingDepartmentId(movingItem.ingredient_name, departments)}
          departments={shoppingDepartmentList(departments)}
          onRename={name => renameItem(movingItem, name)}
          onPick={(departmentId, name) => pickDepartment(movingItem, departmentId, name)}
          onCreate={(departmentName, name) => createDepartment(movingItem, departmentName, name)}
          onDelete={remove}
          onRemove={() => removeItems([movingItem], t('shopping.itemRemoved'))}
          onClose={() => setMovingItem(null)}
        />
      )}

      {showConfirm && (
        <ConfirmSheet
          title={t('shopping.clearQuestion')}
          description={t('shopping.clearText')}
          confirmLabel={t('shopping.clearConfirm')}
          confirmDisabled={!canClear}
          onConfirm={clearList}
          onCancel={() => setShowConfirm(false)}
        />
      )}
    </div>
  );
}
