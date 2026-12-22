import { useNavigate } from 'react-router-dom';
import { t } from '../i18n';
import { useAppData } from '../lib/AppDataContext';
import { formatCompactNumber } from '../lib/compactNumber';
import { isAdjustedMeal, mealRecipeMacros } from '../lib/mealIngredients';
import { resolveMealProduct } from '../lib/mealProducts';
import type { CopySelection } from '../lib/planCopySelection';
import { planMealTitle } from '../lib/planLabels';
import { addFoodPath, planMealPath } from '../lib/planPaths';
import { entityId, slotKey, type PlanMeal } from '../lib/planTransfer';
import { recipeCoverImage } from '../lib/recipeImage';
import { AddField } from './AddField';
import { PlanMealCard } from './PlanMealCard';

interface PlanSlotProps {
  date: string;
  mealType: string;
  isToday: boolean;
  loaded: boolean;
  meals: PlanMeal[];
  selection: CopySelection | null;
  movedMealId?: string;
  onToggle: (slot: string) => void;
  onMealMenu: (meal: PlanMeal) => void;
}

export function PlanSlot({ date, mealType, isToday, loaded, meals, selection, movedMealId, onToggle, onMealMenu }: PlanSlotProps) {
  const navigate = useNavigate();
  const { recipes, userMeals } = useAppData();

  if (!loaded) return <div aria-hidden="true" data-unloaded-slot className="min-h-[56px] w-full rounded-2xl bg-surface-container-low" />;

  const slot = slotKey(date, mealType);
  const mealSelection = selection?.kind === 'meal' ? selection : null;
  const daySelection = selection?.kind === 'day' ? selection : null;
  const isSlotSelected = !!mealSelection?.slots.includes(slot);
  const isSelected = isSlotSelected || !!daySelection?.dates.includes(date);

  const pressSlot = (action: () => void) => {
    if (mealSelection) onToggle(slot);
    else if (!daySelection) action();
  };

  const cardContent = (meal: PlanMeal) => {
    const title = planMealTitle(meal, recipes, userMeals);
    const recipeId = entityId(meal.recipe);
    if (recipeId) {
      const recipe = recipes.find(r => r.id === recipeId);
      if (!recipe) return null;
      return {
        title,
        kcal: mealRecipeMacros(meal, recipe).kcal * (meal.portions_consumed || 1),
        recipeImage: recipeCoverImage(recipe),
        isRecipe: true,
        isChanged: isAdjustedMeal(meal),
      };
    }
    if (entityId(meal.product)) {
      const product = resolveMealProduct(meal, userMeals);
      if (!product) return null;
      const amount = meal.portions_consumed || 100;
      return {
        title,
        kcal: Math.round(product.kcal * (product.unit === 'pc' ? amount : amount / 100)),
        imgSrc: product.image_url,
      };
    }
    return { title, kcal: Number(meal.manual_kcal) || 0, isManual: true };
  };

  return (
    <>
      {meals.map(meal => {
        const content = cardContent(meal);
        return content && (
          <PlanMealCard
            key={meal.id}
            {...content}
            kcal={formatCompactNumber(content.kcal)}
            isCopyMode={!!selection}
            isSelected={isSelected}
            onMenuClick={() => pressSlot(() => onMealMenu(meal))}
            onClick={() => navigate(planMealPath(meal))}
            tip={meal.id === movedMealId ? 'plan-move-meal' : undefined}
          />
        );
      })}
      <AddField
        label={meals.length > 0 ? t('plan.addMore') : t('plan.add')}
        compact={meals.length > 0 && !mealSelection}
        onClick={() => pressSlot(() => navigate(addFoodPath(date, mealType)))}
        isToday={isToday}
        isCopyMode={!!mealSelection}
        copyLabel={mealSelection?.mode === 'move' ? t('plan.move.slot') : t('plan.paste')}
        isSelected={isSlotSelected}
        disabled={!!daySelection}
      />
    </>
  );
}
