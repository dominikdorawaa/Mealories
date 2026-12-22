import { t } from '../i18n';
import { resolveMealProduct } from './mealProducts';
import { formatLocalizedDayWithDate } from './planDates';
import { entityId, type PlanMeal } from './planTransfer';
import { productDisplayName } from './productName';

export const planMealTitle = (meal: PlanMeal, recipes: { id: string; name?: string }[], userMeals: PlanMeal[]) => {
  const recipeId = entityId(meal.recipe);
  if (recipeId) return recipes.find(recipe => recipe.id === recipeId)?.name || '';
  const product = resolveMealProduct(meal, userMeals);
  if (product) return productDisplayName(product);
  return meal.manual_name || t('plan.quickMeal');
};

export const planDayLabel = (date: string) =>
  formatLocalizedDayWithDate(date, t('recipeDetails.locale'), {
    yesterday: t('planTarget.yesterday'),
    today: t('planTarget.today'),
    tomorrow: t('planTarget.tomorrow'),
  });
