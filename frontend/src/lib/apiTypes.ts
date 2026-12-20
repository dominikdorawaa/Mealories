import type { MealIngredient } from './mealIngredients';
import type { ProductMeasure } from './measures';
import type { Appliance, OvenMode } from './oven';
import type { RecipeImage, RecipeImageInput } from './recipeImage';
import type { RecipeStep } from './recipeSteps';

export type EntityId = { id: string };

export type ProductStatus = 'VERIFIED' | 'PENDING' | 'REJECTED';

export type ProductSource = 'OPEN_FOOD_FACTS' | 'USER' | 'BASIC';

export type Product = {
  id: string;
  name: string;
  brand?: string | null;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  saturated_fat?: number | null;
  sugars?: number | null;
  fiber?: number | null;
  salt?: number | null;
  unit?: string | null;
  image_url?: string | null;
  measures?: ProductMeasure[] | null;
  generic_measures?: ProductMeasure[] | null;
  bar_code?: string | null;
  status?: ProductStatus;
  source?: ProductSource;
  created_by?: string | null;
  deleted?: boolean;
  created_at?: string | null;
};

export type ApiProduct = Product;

export type RecipeSummary = {
  id: string;
  name: string;
  images?: RecipeImageInput[] | null;
  kcal?: number | null;
  protein?: number | null;
  fat?: number | null;
  carbs?: number | null;
  prep_time?: number | null;
  portions?: number | null;
  created_by?: string | null;
  status?: string;
  own?: boolean;
  saved?: boolean;
};

export type ProductSearchPage = {
  items: Product[];
  page: number;
  size: number;
  has_next: boolean;
};

export type ApiRecipeIngredient = {
  id?: string;
  name: string;
  amount: number;
  unit: string;
  product?: ApiProduct | null;
  section?: string | null;
};

export type ApiRecipe = {
  id: string;
  name: string;
  images: RecipeImage[];
  kcal: number | null;
  protein: number | null;
  fat: number | null;
  carbs: number | null;
  prep_time: number | null;
  portions: number | null;
  oven_temperature: number | null;
  oven_time: number | null;
  oven_mode: OvenMode | null;
  appliance: Appliance | null;
  steps: RecipeStep[] | null;
  instructions: string[];
  source_url: string | null;
  is_archived: boolean;
  created_by: string | null;
  visibility: 'PRIVATE' | 'PUBLIC';
  own: boolean;
  saved: boolean;
  ingredients: ApiRecipeIngredient[] | null;
  created_at: string | null;
};

export type ApiRecipeInput = Record<string, unknown>;

export type ApiMeal = {
  id: string;
  meal_date: string;
  meal_type: string;
  recipe: ApiRecipe | null;
  product: ApiProduct | null;
  portions_consumed: number | null;
  measure_code: string | null;
  measure_amount: number | null;
  manual_name: string | null;
  manual_kcal: number | null;
  manual_protein: number | null;
  manual_fat: number | null;
  manual_carbs: number | null;
  ingredients: MealIngredient[];
  created_at: string | null;
};

export type ApiMealIngredientInput = {
  name: string;
  amount: number;
  unit: string;
  section: string | null;
  included: boolean;
  product: EntityId | null;
};

export type ApiMealInput = {
  meal_date?: string;
  meal_type?: string;
  recipe?: EntityId | null;
  product?: EntityId | null;
  portions_consumed?: number | null;
  measure_code?: string | null;
  measure_amount?: number | null;
  manual_name?: string | null;
  manual_kcal?: number | null;
  manual_protein?: number | null;
  manual_fat?: number | null;
  manual_carbs?: number | null;
  ingredients?: ApiMealIngredientInput[];
};

export type ApiRecentMeal = {
  created_at: string | null;
  product: ApiProduct | null;
  recipe: EntityId | null;
};

export type ApiProfile = {
  id: string;
  display_name: string | null;
  gender: string | null;
  age: number | null;
  weight: number | null;
  height: number | null;
  target_weight: number | null;
  lifestyle_activity: number | null;
  exercise_activity: number | null;
  activity: string | null;
  goal: string | null;
  change_speed: number | null;
  is_manual_macros: boolean | null;
  target_kcal: number | null;
  target_protein: number | null;
  target_fat: number | null;
  target_carbs: number | null;
  target_protein_min: number | null;
  target_protein_max: number | null;
  target_fat_min: number | null;
  target_fat_max: number | null;
  target_carbs_min: number | null;
  target_carbs_max: number | null;
  meal_config: unknown;
  visible_meals: unknown;
  kitchen_fractions: boolean | null;
  health_consent_at: string | null;
  health_consent_version: string | null;
  seen_tips: string[];
  weight_changed_at: string | null;
};

export type ApiProfileInput = Record<string, unknown>;

export type ApiShoppingItem = {
  id: string;
  ingredient_name: string;
  original_name: string | null;
  quantity: number | null;
  unit: string | null;
  is_checked: boolean;
  category: string | null;
  recipe: ApiRecipe | null;
  created_at: string | null;
};

export type ApiShoppingItemInput = {
  ingredient_name: string;
  original_name?: string | null;
  quantity?: number | null;
  unit?: string | null;
  is_checked?: boolean;
  category?: string | null;
  recipe?: EntityId | null;
};

export type ApiShoppingRecipe = {
  id: string;
  recipe: ApiRecipe;
  portions: number | null;
  ingredients?: ApiRecipeIngredient[];
  created_at: string | null;
};

export type ApiShoppingRecipeInput = {
  recipe: EntityId;
  portions: number;
  meal_id?: string;
};
