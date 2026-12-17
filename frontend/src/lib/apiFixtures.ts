import type { ApiProfile } from './apiTypes';

export function apiProfile(overrides: Partial<ApiProfile> = {}): ApiProfile {
  return {
    id: 'profile-1',
    display_name: null,
    gender: null,
    age: null,
    weight: null,
    height: null,
    target_weight: null,
    lifestyle_activity: null,
    exercise_activity: null,
    activity: null,
    goal: null,
    change_speed: null,
    is_manual_macros: null,
    target_kcal: null,
    target_protein: null,
    target_fat: null,
    target_carbs: null,
    target_protein_min: null,
    target_protein_max: null,
    target_fat_min: null,
    target_fat_max: null,
    target_carbs_min: null,
    target_carbs_max: null,
    meal_config: null,
    visible_meals: null,
    health_consent_at: null,
    health_consent_version: null,
    ...overrides,
  };
}
