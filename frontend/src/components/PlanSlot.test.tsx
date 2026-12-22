import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { CopySelection } from '../lib/planCopySelection'
import type { PlanMeal } from '../lib/planTransfer'
import { PlanSlot } from './PlanSlot'

const navigate = vi.hoisted(() => vi.fn())
const slot = { meal_date: '2026-10-12', meal_type: 'lunch' }
const coffee: PlanMeal = { ...slot, id: 'coffee', manual_name: 'Coffee', manual_kcal: 20 }
const milk = { ...slot, id: 'milk', product: { id: 'milk', name: 'Milk', kcal: 60, unit: 'ml' }, portions_consumed: 250 }
const egg = { ...slot, id: 'egg', product: { id: 'egg', name: 'Egg', kcal: 78, unit: 'pc' }, portions_consumed: 2 }
const omelette: PlanMeal = { ...slot, id: 'omelette', recipe: { id: 'recipe-1' }, portions_consumed: 2 }

vi.mock('react-router-dom', () => ({ useNavigate: () => navigate }))
vi.mock('../lib/AppDataContext', () => ({
  useAppData: () => ({ recipes: [{ id: 'recipe-1', name: 'Omelette', kcal: 400, images: [] }], userMeals: [] }),
}))

function renderSlot(meals: PlanMeal[], selection: CopySelection | null = null, loaded = true) {
  const onToggle = vi.fn()
  const onMealMenu = vi.fn()
  const { container } = render(
    <PlanSlot date="2026-10-12" mealType="lunch" isToday={false} loaded={loaded} meals={meals} selection={selection} onToggle={onToggle} onMealMenu={onMealMenu} />,
  )
  return { container, onToggle, onMealMenu }
}

const shownKcal = () => screen.getAllByTestId('plan-card-kcal').map(label => label.textContent)

afterEach(() => {
  cleanup()
  navigate.mockClear()
})

describe('PlanSlot', () => {
  it('counts calories by portion, weight and piece', () => {
    renderSlot([omelette, milk, egg, coffee])

    expect(shownKcal()).toEqual(['800 kcal', '150 kcal', '156 kcal', '20 kcal'])
  })

  it('opens a meal, its menu and adding more', () => {
    const { onMealMenu } = renderSlot([milk])

    fireEvent.click(screen.getByRole('button', { name: 'Milk' }))
    expect(navigate).toHaveBeenLastCalledWith('/product/milk?selectDate=2026-10-12&selectType=lunch&mealId=milk')
    fireEvent.click(screen.getByRole('button', { name: 'Dodaj więcej' }))
    expect(navigate).toHaveBeenLastCalledWith('/add-food?selectDate=2026-10-12&selectType=lunch')
    fireEvent.click(screen.getByRole('button', { name: /^Opcje: / }))
    expect(onMealMenu).toHaveBeenCalledWith(milk)
  })

  it('picks the slot by its meal or its field while a meal is being moved', () => {
    const { onToggle } = renderSlot([coffee], { kind: 'meal', mode: 'move', meal: egg, slots: ['2026-10-12_lunch'] })

    expect(screen.getByRole('button', { name: 'Coffee' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Coffee' }))
    fireEvent.click(screen.getByRole('button', { name: /Tutaj/ }))

    expect(onToggle.mock.calls).toEqual([['2026-10-12_lunch'], ['2026-10-12_lunch']])
    expect(navigate).not.toHaveBeenCalled()
  })

  it('does nothing when tapped while a day is being copied', () => {
    const { onToggle, onMealMenu } = renderSlot([coffee], { kind: 'day', date: '2026-10-11', dates: ['2026-10-12'] })

    expect(screen.getByRole('button', { name: 'Coffee' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Coffee' }))
    expect((screen.getByRole('button', { name: 'Dodaj więcej' }) as HTMLButtonElement).disabled).toBe(true)

    expect(onToggle).not.toHaveBeenCalled()
    expect(onMealMenu).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('offers nothing to tap until the day is loaded', () => {
    const { container } = renderSlot([], null, false)

    expect(container.querySelector('[data-unloaded-slot]')).not.toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
