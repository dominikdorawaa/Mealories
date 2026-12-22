import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, renderHook } from '@testing-library/react'
import { useMidnightRollover } from './useMidnightRollover'

let visibility: DocumentVisibilityState = 'visible'

function showApp() {
  visibility = 'visible'
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 9, 12, 23, 59, 0))
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('useMidnightRollover', () => {
  it('reports every new day while the app stays open', () => {
    const onNewDay = vi.fn()
    renderHook(() => useMidnightRollover(onNewDay))

    vi.advanceTimersByTime(59_000)
    expect(onNewDay).not.toHaveBeenCalled()

    vi.advanceTimersByTime(2_000)
    expect(onNewDay).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(24 * 60 * 60 * 1000)
    expect(onNewDay).toHaveBeenCalledTimes(2)
  })

  it('reports a new day once when the app is shown again', () => {
    const onNewDay = vi.fn()
    renderHook(() => useMidnightRollover(onNewDay))
    vi.setSystemTime(new Date(2026, 9, 13, 8, 0, 0))

    showApp()
    window.dispatchEvent(new Event('focus'))

    expect(onNewDay).toHaveBeenCalledTimes(1)
  })

  it('stays quiet when the app is shown again on the same day', () => {
    const onNewDay = vi.fn()
    renderHook(() => useMidnightRollover(onNewDay))

    showApp()

    expect(onNewDay).not.toHaveBeenCalled()
  })

  it('waits until the app is visible', () => {
    const onNewDay = vi.fn()
    renderHook(() => useMidnightRollover(onNewDay))
    vi.setSystemTime(new Date(2026, 9, 13, 8, 0, 0))
    visibility = 'hidden'

    window.dispatchEvent(new Event('focus'))
    expect(onNewDay).not.toHaveBeenCalled()

    showApp()
    expect(onNewDay).toHaveBeenCalledTimes(1)
  })

  it('calls the callback from the latest render', () => {
    const first = vi.fn()
    const latest = vi.fn()
    const { rerender } = renderHook(({ onNewDay }) => useMidnightRollover(onNewDay), { initialProps: { onNewDay: first } })
    rerender({ onNewDay: latest })

    vi.advanceTimersByTime(61_000)

    expect(first).not.toHaveBeenCalled()
    expect(latest).toHaveBeenCalledTimes(1)
  })

  it('stops watching after unmount', () => {
    const onNewDay = vi.fn()
    const { unmount } = renderHook(() => useMidnightRollover(onNewDay))
    unmount()

    vi.advanceTimersByTime(61_000)
    showApp()

    expect(onNewDay).not.toHaveBeenCalled()
  })
})
