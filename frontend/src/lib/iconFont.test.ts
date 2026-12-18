import { afterEach, describe, expect, it, vi } from 'vitest'
import { showIconsOnceLoaded } from './iconFont'

function stubFonts(load: () => Promise<unknown>) {
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load } })
}

function iconsShown() {
  return document.documentElement.classList.contains('icons-ready')
}

afterEach(() => {
  Reflect.deleteProperty(document, 'fonts')
  document.documentElement.classList.remove('icons-ready')
  vi.restoreAllMocks()
})

describe('showIconsOnceLoaded', () => {
  it('keeps icons hidden until their font has loaded', async () => {
    let finish = () => {}
    stubFonts(() => new Promise<void>(resolve => { finish = resolve }))

    const shown = showIconsOnceLoaded()
    expect(iconsShown()).toBe(false)

    finish()
    await shown
    expect(iconsShown()).toBe(true)
  })

  it('keeps icon names hidden when the font cannot be loaded', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    stubFonts(() => Promise.reject(new Error('offline')))

    await showIconsOnceLoaded()

    expect(iconsShown()).toBe(false)
    expect(logged).toHaveBeenCalledOnce()
  })
})
