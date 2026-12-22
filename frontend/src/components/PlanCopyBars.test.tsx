import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { DayCopyBar, MealCopyBar } from './PlanCopyBars'

const omelette = { id: 'meal-1', meal_date: '2026-10-12', meal_type: 'breakfast', recipe: { id: 'recipe-1' } }
const actions = () => ({ busy: false, onConfirm: vi.fn(), onCancel: vi.fn() })
const button = (name: RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement

vi.mock('../lib/AppDataContext', () => ({
  useAppData: () => ({ recipes: [{ id: 'recipe-1', name: 'Omelette', images: [] }], userMeals: [] }),
}))

afterEach(cleanup)

describe('plan copy bars', () => {
  it('names the copied meal and pastes into the picked slots', () => {
    const { onConfirm, onCancel, busy } = actions()
    render(<MealCopyBar selection={{ kind: 'meal', mode: 'copy', meal: omelette, slots: ['2026-10-13_lunch', '2026-10-14_lunch'] }} sourceDay="Monday, 12 October" busy={busy} onConfirm={onConfirm} onCancel={onCancel} />)

    expect(screen.getByText('Omelette')).toBeTruthy()
    expect(screen.getByText(/Monday, 12 October/)).toBeTruthy()
    fireEvent.click(button(/Wklej \(2\)/))
    fireEvent.click(button(/Anuluj/))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('waits for a slot before moving a meal', () => {
    render(<MealCopyBar selection={{ kind: 'meal', mode: 'move', meal: omelette, slots: [] }} sourceDay="" {...actions()} />)

    expect(screen.getByText(/Przenoszenie: Omelette/)).toBeTruthy()
    expect(button(/Przenieś/).disabled).toBe(true)
  })

  it('blocks pasting a day while the previous paste is still saving', () => {
    render(<DayCopyBar selection={{ kind: 'day', date: '2026-10-12', dates: ['2026-10-13'] }} sourceDay="Monday, 12 October" {...actions()} busy />)

    expect(screen.getByText(/Monday, 12 October/)).toBeTruthy()
    expect(button(/Wklej \(1\)/).disabled).toBe(true)
  })
})
