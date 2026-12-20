import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { BottomNav } from './BottomNav'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function TabPage() {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <output data-testid="path">{location.pathname}</output>
      <button type="button" onClick={() => navigate(-1)}>system back</button>
      <button type="button" onClick={() => navigate('/recipe/1')}>open details</button>
      <BottomNav />
    </>
  )
}

function DetailsPage() {
  const navigate = useNavigate()
  return (
    <>
      <output data-testid="path">details</output>
      <input aria-label="search" />
      <button type="button" onClick={() => navigate(-1)}>system back</button>
    </>
  )
}

function renderApp(initialEntries: string[] = ['/']) {
  return render(
    <MemoryRouter initialEntries={['/start', ...initialEntries]} initialIndex={initialEntries.length}>
      <Routes>
        <Route path="/start" element={<output data-testid="path">outside</output>} />
        <Route path="/" element={<TabPage />} />
        <Route path="/recipes" element={<TabPage />} />
        <Route path="/cart" element={<TabPage />} />
        <Route path="/profile" element={<TabPage />} />
        <Route path="/recipe/:id" element={<DetailsPage />} />
      </Routes>
    </MemoryRouter>
  )
}

function currentPath() {
  return screen.getByTestId('path').textContent
}

function swipe(dx: number) {
  const startX = 200
  fireEvent.touchStart(document.body, { touches: [{ clientX: startX, clientY: 300 }] })
  fireEvent.touchEnd(document.body, { changedTouches: [{ clientX: startX + dx, clientY: 305 }] })
}

function stubViewport(width: number, height: number) {
  const viewport = Object.assign(new EventTarget(), { width, height, scale: 1 })
  vi.stubGlobal('visualViewport', viewport)
  return (size: { width?: number; height?: number; scale?: number }) => act(() => {
    Object.assign(viewport, size)
    viewport.dispatchEvent(new Event('resize'))
  })
}

function barHidden() {
  return screen.getByRole('navigation', { hidden: true }).getAttribute('aria-hidden') === 'true'
}

function tab(name: string) {
  return screen.getByRole('link', { name })
}

describe('BottomNav', () => {
  it('floats close to the bottom edge above the phone gesture bar', () => {
    renderApp()

    expect(screen.getByRole('navigation').querySelector('div')?.className).toContain('bottom-[calc(0.5rem+env(safe-area-inset-bottom))]')
  })

  it('covers the page content scrolled below it', () => {
    renderApp()

    const classes = screen.getByTestId('tab-bar').className.split(' ')
    expect(classes).toContain('bg-surface-container-lowest')
  })

  it('uses rounded rectangles for the bar and its tabs', () => {
    renderApp()

    expect(screen.getByRole('navigation').querySelector('div')?.className).toContain('rounded-[22px]')
    expect(tab('Plan').className).toContain('rounded-[18px]')
  })

  it('links to every main section with translated labels', () => {
    renderApp()

    const links = screen.getAllByRole('link')
    expect(links.map(link => link.textContent)).toEqual(['calendar_monthPlan', 'restaurant_menuPrzepisy', 'checklistZakupy', 'more_horizWięcej'])
    expect(links.map(link => link.getAttribute('href'))).toEqual(['/', '/recipes', '/cart', '/profile'])
  })

  it('highlights the section that is currently open', () => {
    renderApp(['/recipes'])

    expect(tab('Przepisy').getAttribute('aria-current')).toBe('page')
    expect(tab('Przepisy').className).toContain('bg-primary/10')
    expect(tab('Plan').getAttribute('aria-current')).toBeNull()
    expect(tab('Plan').className).toContain('text-on-surface-variant')
  })

  it('returns to the plan when going back from another tab', () => {
    renderApp()

    fireEvent.click(tab('Przepisy'))
    fireEvent.click(tab('Zakupy'))
    fireEvent.click(tab('Więcej'))
    expect(currentPath()).toBe('/profile')

    fireEvent.click(screen.getByText('system back'))
    expect(currentPath()).toBe('/')

    fireEvent.click(screen.getByText('system back'))
    expect(currentPath()).toBe('outside')
  })

  it('goes back in history when the plan tab is picked after leaving the plan', () => {
    renderApp()

    fireEvent.click(tab('Zakupy'))
    fireEvent.click(tab('Plan'))
    expect(currentPath()).toBe('/')

    fireEvent.click(screen.getByText('system back'))
    expect(currentPath()).toBe('outside')
  })

  it('puts the plan below a tab that was opened directly', () => {
    renderApp(['/cart'])
    expect(currentPath()).toBe('/cart')

    fireEvent.click(screen.getByText('system back'))
    expect(currentPath()).toBe('/')

    fireEvent.click(screen.getByText('system back'))
    expect(currentPath()).toBe('outside')
  })

  it('returns to the plan after switching tabs from a tab opened directly', () => {
    renderApp(['/recipes'])

    fireEvent.click(tab('Zakupy'))
    fireEvent.click(screen.getByText('system back'))
    expect(currentPath()).toBe('/')

    fireEvent.click(screen.getByText('system back'))
    expect(currentPath()).toBe('outside')
  })

  it('goes back to the plan below when the plan tab is picked on a tab opened directly', () => {
    renderApp(['/profile'])

    fireEvent.click(tab('Plan'))
    expect(currentPath()).toBe('/')

    fireEvent.click(screen.getByText('system back'))
    expect(currentPath()).toBe('outside')
  })

  it('keeps the way back to the plan after visiting details from a tab', () => {
    renderApp()

    fireEvent.click(tab('Przepisy'))
    fireEvent.click(screen.getByText('open details'))
    fireEvent.click(screen.getByText('system back'))
    expect(currentPath()).toBe('/recipes')

    fireEvent.click(screen.getByText('system back'))
    expect(currentPath()).toBe('/')
  })

  it('scrolls the open tab to the top when its tab is picked again', () => {
    const calls: unknown[] = []
    const original = window.scrollTo
    window.scrollTo = ((...args: unknown[]) => { calls.push(args[0]) }) as typeof window.scrollTo
    try {
      renderApp(['/recipes'])

      fireEvent.click(tab('Przepisy'))

      expect(currentPath()).toBe('/recipes')
      expect(calls).toEqual([{ top: 0, behavior: 'smooth' }])
    } finally {
      window.scrollTo = original
    }
  })

  it('switches to the neighbouring tab after a horizontal swipe', () => {
    renderApp()
    fireEvent.click(tab('Przepisy'))

    swipe(-120)
    expect(currentPath()).toBe('/cart')

    swipe(120)
    swipe(120)
    expect(currentPath()).toBe('/')
  })

  it('ignores swipes on the plan and past the last tab', () => {
    renderApp()
    swipe(-120)
    expect(currentPath()).toBe('/')

    fireEvent.click(tab('Więcej'))
    swipe(-120)
    expect(currentPath()).toBe('/profile')
  })

  it('ignores a gesture that started where a swipe is not allowed', () => {
    renderApp(['/recipes'])
    const input = document.createElement('input')
    document.body.appendChild(input)

    fireEvent.touchStart(input, { touches: [{ clientX: 300, clientY: 300 }] })
    fireEvent.touchEnd(input, { changedTouches: [{ clientX: 180, clientY: 300 }] })
    fireEvent.touchCancel(window)
    fireEvent.touchEnd(document.body, { changedTouches: [{ clientX: 180, clientY: 300 }] })

    expect(currentPath()).toBe('/recipes')
    input.remove()
  })

  it('hides while a text field has focus so it does not cover the keyboard area', () => {
    renderApp()
    const input = document.createElement('input')
    document.body.appendChild(input)
    const checkbox = document.createElement('input')
    checkbox.type = 'checkbox'
    document.body.appendChild(checkbox)

    act(() => input.focus())
    expect(screen.getByRole('navigation', { hidden: true }).getAttribute('aria-hidden')).toBe('true')

    act(() => checkbox.focus())
    expect(screen.getByRole('navigation').getAttribute('aria-hidden')).toBeNull()

    input.remove()
    checkbox.remove()
  })

  it('shows again when the focused text field is removed together with its sheet', async () => {
    renderApp()
    const sheet = document.createElement('div')
    const input = document.createElement('input')
    sheet.appendChild(input)
    document.body.appendChild(sheet)
    act(() => input.focus())
    expect(screen.getByRole('navigation', { hidden: true }).getAttribute('aria-hidden')).toBe('true')

    act(() => sheet.remove())

    await waitFor(() => expect(screen.getByRole('navigation').getAttribute('aria-hidden')).toBeNull())
  })

  it('shows after going back from a page whose text field still had focus', () => {
    renderApp(['/recipes'])
    fireEvent.click(screen.getByText('open details'))
    act(() => screen.getByRole('textbox', { name: 'search' }).focus())

    fireEvent.click(screen.getByText('system back'))

    expect(currentPath()).toBe('/recipes')
    expect(barHidden()).toBe(false)
  })

  it('follows the keyboard when the back gesture closes it but the field keeps focus', () => {
    const resize = stubViewport(360, 780)
    renderApp()
    const input = document.createElement('input')
    document.body.appendChild(input)

    act(() => input.focus())
    resize({ height: 600 })
    resize({ height: 460 })
    expect(barHidden()).toBe(true)

    resize({ height: 780 })
    expect(document.activeElement).toBe(input)
    expect(barHidden()).toBe(false)

    resize({ height: 460 })
    expect(barHidden()).toBe(true)

    input.remove()
  })

  it('stays hidden while typing when the screen rotates, zooms or the address bar collapses', () => {
    const resize = stubViewport(780, 360)
    renderApp()
    const input = document.createElement('input')
    document.body.appendChild(input)
    act(() => input.focus())
    resize({ height: 160 })

    resize({ width: 360, height: 460 })
    expect(barHidden()).toBe(true)

    resize({ height: 516 })
    expect(barHidden()).toBe(true)

    resize({ width: 180, height: 230, scale: 2 })
    resize({ width: 360, height: 460, scale: 1 })
    expect(barHidden()).toBe(true)

    input.remove()
  })
})
