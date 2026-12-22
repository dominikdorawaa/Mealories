import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PlanDayActionSheet } from './PlanDayActionSheet'

vi.mock('../lib/AppDataContext', () => ({
  useAppData: () => ({ getConsumedForDay: () => ({ kcal: 1450, protein: 0, fat: 0, carbs: 0 }) }),
}))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 12, 12))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('PlanDayActionSheet', () => {
  it('shows the day with its calories and runs the picked action', () => {
    const actions = { onCopyToNextDay: vi.fn(), onCopyToOtherDays: vi.fn(), onDelete: vi.fn(), onClose: vi.fn() }
    render(<PlanDayActionSheet date="2026-10-13" {...actions} />)

    const text = screen.getByRole('dialog').textContent
    expect(text).toContain('Jutro, 13 października')
    expect(text).toMatch(/1\s?450 kcal/)
    fireEvent.click(screen.getByRole('button', { name: /następny dzień/i }))
    expect(actions.onCopyToNextDay).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Skopiuj posiłki na inne dni' }))
    expect(actions.onCopyToOtherDays).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: /usuń/i }))
    expect(actions.onDelete).toHaveBeenCalledTimes(1)
  })
})
