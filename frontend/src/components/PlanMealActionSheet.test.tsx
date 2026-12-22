import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { PlanMeal } from '../lib/planTransfer'
import { PlanMealActionSheet } from './PlanMealActionSheet'

const navigate = vi.hoisted(() => vi.fn())
const milk = { id: 'meal-1', meal_date: '2026-10-12', meal_type: 'lunch', product: { id: 'milk', name: 'Milk', kcal: 60 } }

vi.mock('react-router-dom', () => ({ useNavigate: () => navigate }))
vi.mock('../lib/AppDataContext', () => ({
  useAppData: () => ({
    recipes: [{ id: 'recipe-1', name: 'Omelette', images: [] }],
    userMeals: [],
    profile: { visible_meals: ['breakfast', 'lunch'] },
    getConsumedForDay: (_date: string, excludedMealId?: string) => ({ kcal: excludedMealId ? 500 : 650, protein: 0, fat: 0, carbs: 0 }),
  }),
}))

function renderSheet(meal: PlanMeal) {
  const actions = { onCopyToNextDay: vi.fn(), onCopyToOtherDays: vi.fn(), onMove: vi.fn(), onDelete: vi.fn(), onClose: vi.fn() }
  render(<PlanMealActionSheet meal={meal} {...actions} />)
  return actions
}

afterEach(() => {
  cleanup()
  navigate.mockClear()
})

describe('PlanMealActionSheet', () => {
  it('shows the meal with the calories it adds to the day', () => {
    renderSheet(milk)

    const text = screen.getByRole('dialog').textContent
    expect(text).toContain('Milk')
    expect(text).toContain('150 kcal')
  })

  it('opens the meal for editing and closes itself', () => {
    const { onClose } = renderSheet(milk)

    fireEvent.click(screen.getByRole('button', { name: /edytuj/i }))

    expect(navigate).toHaveBeenCalledWith('/product/milk?selectDate=2026-10-12&selectType=lunch&mealId=meal-1')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('shows the recipe name', () => {
    renderSheet({ ...milk, product: null, recipe: 'recipe-1' })

    expect(screen.getByRole('heading', { name: 'Omelette' })).toBeTruthy()
  })

  it.each([
    ['Skopiuj na następny dzień', 'onCopyToNextDay'],
    ['Skopiuj na inne dni', 'onCopyToOtherDays'],
    ['Przenieś do...', 'onMove'],
    ['Usuń posiłek', 'onDelete'],
  ] as const)('runs only its own action for %s', (label, action) => {
    const actions = renderSheet(milk)

    fireEvent.click(screen.getByRole('button', { name: label }))

    expect(Object.entries(actions).filter(([, handler]) => handler.mock.calls.length > 0).map(([name]) => name)).toEqual([action])
  })
})
