import { describe, expect, it } from 'vitest'
import { addFoodPath, planMealPath } from './planPaths'

const slot = { id: 'meal-1', meal_date: '2026-10-12', meal_type: 'lunch' }

describe('plan paths', () => {
  it('opens adding food to a slot', () => {
    expect(addFoodPath('2026-10-12', 'lunch')).toBe('/add-food?selectDate=2026-10-12&selectType=lunch')
  })

  it('opens a planned meal where it can be edited', () => {
    expect(planMealPath({ ...slot, recipe: { id: 'recipe-1' } })).toBe('/recipe/recipe-1?selectDate=2026-10-12&selectType=lunch&mealId=meal-1')
    expect(planMealPath({ ...slot, product: 'product-1' })).toBe('/product/product-1?selectDate=2026-10-12&selectType=lunch&mealId=meal-1')
    expect(planMealPath({ ...slot, manual_name: 'Coffee' })).toBe('/add-food?selectDate=2026-10-12&selectType=lunch&mealId=meal-1')
  })
})
