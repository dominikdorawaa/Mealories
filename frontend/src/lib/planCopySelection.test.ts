import { describe, expect, it } from 'vitest'
import { copySelectionReducer, type CopySelection, type CopySelectionAction } from './planCopySelection'
import type { PlanMeal } from './planTransfer'

const omelette: PlanMeal = { id: 'meal-1', meal_date: '2026-10-12', meal_type: 'breakfast' }

const copyMeal: CopySelectionAction = { type: 'startMeal', mode: 'copy', meal: omelette }
const moveMeal: CopySelectionAction = { type: 'startMeal', mode: 'move', meal: omelette }
const copyDay: CopySelectionAction = { type: 'startDay', date: '2026-10-12' }
const toggleSlot = (slot: string): CopySelectionAction => ({ type: 'toggleSlot', slot })
const toggleDate = (date: string): CopySelectionAction => ({ type: 'toggleDate', date })

const after = (...actions: CopySelectionAction[]) =>
  actions.reduce<CopySelection | null>(copySelectionReducer, null)

describe('copySelectionReducer', () => {
  it('collects and drops the slots a meal is copied to', () => {
    expect(after(copyMeal)).toEqual({ kind: 'meal', mode: 'copy', meal: omelette, slots: [] })
    expect(after(copyMeal, toggleSlot('2026-10-13_lunch'), toggleSlot('2026-10-14_lunch'))).toMatchObject({ slots: ['2026-10-13_lunch', '2026-10-14_lunch'] })
    expect(after(copyMeal, toggleSlot('2026-10-13_lunch'), toggleSlot('2026-10-14_lunch'), toggleSlot('2026-10-13_lunch'))).toMatchObject({ slots: ['2026-10-14_lunch'] })
  })

  it('lets a meal be copied again into its own slot', () => {
    expect(after(copyMeal, toggleSlot('2026-10-12_breakfast'))).toMatchObject({ slots: ['2026-10-12_breakfast'] })
  })

  it('keeps one slot when moving a meal', () => {
    expect(after(moveMeal, toggleSlot('2026-10-13_lunch'), toggleSlot('2026-10-14_lunch'))).toMatchObject({ slots: ['2026-10-14_lunch'] })
    expect(after(moveMeal, toggleSlot('2026-10-13_lunch'), toggleSlot('2026-10-13_lunch'))).toMatchObject({ slots: [] })
  })

  it('does not move a meal into the slot it is already in', () => {
    expect(after(moveMeal, toggleSlot('2026-10-13_lunch'), toggleSlot('2026-10-12_breakfast'))).toMatchObject({ slots: ['2026-10-13_lunch'] })
  })

  it('collects the days a day is copied to, without the day itself', () => {
    expect(after(copyDay, toggleDate('2026-10-12'), toggleDate('2026-10-13'), toggleDate('2026-10-15'))).toEqual({ kind: 'day', date: '2026-10-12', dates: ['2026-10-13', '2026-10-15'] })
    expect(after(copyDay, toggleDate('2026-10-13'), toggleDate('2026-10-13'))).toMatchObject({ dates: [] })
  })

  it('does not mix slots and days', () => {
    expect(after(copyMeal, toggleDate('2026-10-13'))).toMatchObject({ slots: [] })
    expect(after(copyDay, toggleSlot('2026-10-13_lunch'))).toMatchObject({ dates: [] })
  })

  it('forgets the previous selection when a new one starts', () => {
    expect(after(copyDay, toggleDate('2026-10-13'), copyMeal)).toEqual({ kind: 'meal', mode: 'copy', meal: omelette, slots: [] })
  })

  it('selects nothing after cancelling and ignores later taps', () => {
    expect(after(copyDay, toggleDate('2026-10-13'), { type: 'cancel' }, toggleDate('2026-10-14'), toggleSlot('2026-10-14_lunch'))).toBeNull()
  })
})
