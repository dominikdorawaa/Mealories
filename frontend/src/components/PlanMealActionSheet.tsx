import { useNavigate } from 'react-router-dom';
import { t } from '../i18n';
import { useAppData } from '../lib/AppDataContext';
import { formatCompactNumber } from '../lib/compactNumber';
import { resolveMealProduct } from '../lib/mealProducts';
import { mealColor, mealTypeName, profileMealTypes } from '../lib/mealTypes';
import { formatDayMonth, formatShortWeekday } from '../lib/planDates';
import { planMealTitle } from '../lib/planLabels';
import { planMealPath } from '../lib/planPaths';
import { entityId, type PlanMeal } from '../lib/planTransfer';
import { recipeCoverImage } from '../lib/recipeImage';
import { PlanAction, PlanActionGroup, PlanActionSheet, PlanSheetThumb } from './PlanActionSheet';

interface PlanMealActionSheetProps {
  meal: PlanMeal;
  onCopyToNextDay: () => void;
  onCopyToOtherDays: () => void;
  onMove: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export function PlanMealActionSheet({ meal, onCopyToNextDay, onCopyToOtherDays, onMove, onDelete, onClose }: PlanMealActionSheetProps) {
  const navigate = useNavigate();
  const { recipes, userMeals, profile, getConsumedForDay } = useAppData();

  const mealTypes = profileMealTypes(profile);
  const color = mealColor(mealTypes.filter(type => type.visible).findIndex(type => type.id === meal.meal_type));
  const kcal = getConsumedForDay(meal.meal_date).kcal - getConsumedForDay(meal.meal_date, meal.id).kcal;
  const title = planMealTitle(meal, recipes, userMeals);
  const recipeId = entityId(meal.recipe);
  const recipe = recipeId ? recipes.find(r => r.id === recipeId) : undefined;
  const product = recipeId ? null : resolveMealProduct(meal, userMeals);

  const editMeal = () => {
    navigate(planMealPath(meal));
    onClose();
  };

  return (
    <PlanActionSheet
      label={t('plan.meal.manage')}
      title={title}
      meta={(
        <>
          <span aria-hidden="true" className="w-[7px] h-[7px] rounded-full shrink-0" style={{ backgroundColor: color, boxShadow: `0 0 0 3px ${color}38` }} />
          <span className="truncate">{mealTypeName(meal.meal_type, mealTypes)} · {formatShortWeekday(meal.meal_date, t('recipeDetails.locale'))} {formatDayMonth(meal.meal_date)} · <span className="font-semibold text-primary tabular-nums">{formatCompactNumber(kcal)} kcal</span></span>
        </>
      )}
      leading={<PlanSheetThumb kind={recipe ? 'recipe' : product ? 'product' : 'manual'} recipeImage={recipeCoverImage(recipe)} imageUrl={product?.image_url} alt={title} />}
      onClose={onClose}
    >
      <PlanActionGroup>
        <PlanAction icon="edit" label={t('plan.meal.edit')} onClick={editMeal} />
      </PlanActionGroup>
      <PlanActionGroup>
        <PlanAction icon="event_upcoming" label={t('plan.copyToNextDay')} onClick={onCopyToNextDay} />
        <PlanAction icon="edit_calendar" label={t('plan.meal.copyToOtherDays')} onClick={onCopyToOtherDays} />
        <PlanAction icon="drive_file_move" label={t('plan.meal.moveTo')} onClick={onMove} />
      </PlanActionGroup>
      <PlanActionGroup>
        <PlanAction icon="delete" label={t('plan.meal.delete')} onClick={onDelete} danger />
      </PlanActionGroup>
    </PlanActionSheet>
  );
}
