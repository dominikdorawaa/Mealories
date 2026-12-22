import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { readPlanReturnPosition, rememberPlanReturnPosition } from './planPosition'
import { usePlanWindow } from './usePlanWindow'

const COLUMN_WIDTH = 120

function planScroller() {
  const scroller = document.createElement('div')
  const column = document.createElement('div')
  column.setAttribute('data-day-column', '')
  Object.defineProperty(column, 'offsetWidth', { value: COLUMN_WIDTH })
  scroller.append(column)
  return scroller
}

function renderPlanWindow() {
  const scroller = planScroller()
  const { result, rerender, unmount } = renderHook(({ ready }) => usePlanWindow(ready), { initialProps: { ready: false } })
  result.current.scrollRef.current = scroller
  rerender({ ready: true })
  return { result, scroller, unmount }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 9, 12, 12, 0, 0))
  sessionStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('usePlanWindow', () => {
  it('starts at today with a week before it ready', () => {
    const { result, scroller } = renderPlanWindow()

    expect(result.current.days[0].date).toBe('2026-10-05')
    expect(result.current.days.at(-1)?.date).toBe('2026-10-25')
    expect(result.current.visibleStart).toBe('2026-10-12')
    expect(result.current.settledDays.map(day => day.date)).toEqual(['2026-10-12', '2026-10-13', '2026-10-14'])
    expect(result.current.todayVisible).toBe(true)
    expect(scroller.scrollLeft).toBe(7 * COLUMN_WIDTH)
  })

  it('scrolls to a loaded day and opens a new window for a distant one', () => {
    const { result } = renderPlanWindow()

    act(() => result.current.selectDay('2026-10-15'))
    expect(result.current.visibleStart).toBe('2026-10-15')
    expect(result.current.days[0].date).toBe('2026-10-05')

    act(() => result.current.selectDay('2026-12-01'))
    expect(result.current.visibleStart).toBe('2026-12-01')
    expect(result.current.days[0].date).toBe('2026-11-24')
    expect(result.current.todayVisible).toBe(false)
  })

  it('moves the window once scrolling near its edge settles', () => {
    const { result, scroller } = renderPlanWindow()

    scroller.scrollLeft = 15 * COLUMN_WIDTH
    act(() => result.current.handleScroll())
    expect(result.current.days[0].date).toBe('2026-10-05')
    act(() => vi.advanceTimersByTime(150))

    expect(result.current.days[0].date).toBe('2026-10-12')
    expect(result.current.visibleStart).toBe('2026-10-20')
    expect(result.current.stripStart).toBe('2026-10-19')
    expect(scroller.scrollLeft).toBe(8 * COLUMN_WIDTH)
  })

  it('swipes only the strip and brings it back with today', () => {
    const { result } = renderPlanWindow()

    act(() => result.current.swipeStripWeek(1))
    expect(result.current.stripStart).toBe('2026-10-19')
    expect(result.current.visibleStart).toBe('2026-10-12')

    act(() => result.current.goToToday())
    expect(result.current.stripStart).toBe('2026-10-12')
  })

  it('moves to the new day at midnight', () => {
    vi.setSystemTime(new Date(2026, 9, 12, 23, 59, 0))
    const { result } = renderPlanWindow()

    act(() => vi.advanceTimersByTime(61_000))

    expect(result.current.visibleStart).toBe('2026-10-13')
    expect(result.current.stripStart).toBe('2026-10-13')
    expect(result.current.days[0].date).toBe('2026-10-06')
  })

  it('restores the remembered place and remembers it again when leaving', () => {
    rememberPlanReturnPosition({ startDate: '2026-11-02', visibleIndex: 9, stripStart: '2026-11-09' })
    const { result, unmount } = renderPlanWindow()

    expect(result.current.visibleStart).toBe('2026-11-11')
    expect(result.current.stripStart).toBe('2026-11-09')
    sessionStorage.clear()
    unmount()

    expect(readPlanReturnPosition()).toEqual({ startDate: '2026-11-02', visibleIndex: 9, stripStart: '2026-11-09' })
  })
})
