import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { planDayLabel, planMealTitle } from './planLabels'

const slot = { id: 'meal-1', meal_date: '2026-10-12', meal_type: 'lunch' }
const recipes = [{ id: 'recipe-1', name: 'Omelette' }]

describe('planMealTitle', () => {
  it('names a meal after its recipe, product or own name', () => {
    expect(planMealTitle({ ...slot, recipe: 'recipe-1' }, recipes, [])).toBe('Omelette')
    expect(planMealTitle({ ...slot, product: { id: 'milk', name: 'Milk' } as { id: string } }, recipes, [])).toBe('Milk')
    expect(planMealTitle({ ...slot, manual_name: 'Coffee' }, recipes, [])).toBe('Coffee')
  })

  it('calls an unnamed meal a quick meal and leaves a missing recipe empty', () => {
    expect(planMealTitle(slot, recipes, [])).toBe('Szybki posiłek')
    expect(planMealTitle({ ...slot, recipe: 'deleted' }, recipes, [])).toBe('')
  })
})

describe('planDayLabel', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 9, 12, 12))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('names the days next to today and keeps the date', () => {
    expect(planDayLabel('2026-10-12')).toBe('Dzisiaj, 12 października')
    expect(planDayLabel('2026-10-13')).toBe('Jutro, 13 października')
    expect(planDayLabel('2026-10-20')).toBe('Wtorek, 20 października')
  })
})
