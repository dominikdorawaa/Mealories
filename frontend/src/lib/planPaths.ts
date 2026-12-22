import { entityId, type PlanMeal } from './planTransfer';

const slotQuery = (date: string, mealType: string) => `selectDate=${date}&selectType=${mealType}`;

export const addFoodPath = (date: string, mealType: string) => `/add-food?${slotQuery(date, mealType)}`;

export const planMealPath = (meal: PlanMeal) => {
  const recipeId = entityId(meal.recipe);
  const productId = entityId(meal.product);
  const query = `${slotQuery(meal.meal_date, meal.meal_type)}&mealId=${meal.id}`;
  if (recipeId) return `/recipe/${recipeId}?${query}`;
  if (productId) return `/product/${productId}?${query}`;
  return `/add-food?${query}`;
};
