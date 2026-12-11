import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { ThemeToggle } from './ThemeToggle'
import { useApplyTheme } from '@/hooks/useResolvedTheme'
import { useThemeStore } from '@/stores/themeStore'

function TestApp() {
  useApplyTheme()
  return <ThemeToggle />
}

describe('theme application', () => {
  let matches: boolean
  let listeners: Set<() => void>

  beforeEach(() => {
    matches = false
    listeners = new Set()
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      get matches() { return matches },
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    })))
    useThemeStore.setState({ theme: 'system' })
    document.documentElement.className = ''
    delete document.documentElement.dataset.theme
  })

  it('follows changes to the system preference without a theme attribute', () => {
    render(<TestApp />)
    expect(document.documentElement).not.toHaveAttribute('data-theme')
    expect(document.documentElement).toHaveClass('light')
    act(() => {
      matches = true
      listeners.forEach((listener) => listener())
    })
    expect(document.documentElement).toHaveClass('dark')
    expect(screen.getByRole('button')).toHaveAttribute('title', 'Switch to light mode')
  })

  it('allows explicit overrides and toggles relative to the resolved theme', async () => {
    const user = userEvent.setup()
    matches = true
    render(<TestApp />)
    await user.click(screen.getByRole('button'))
    expect(document.documentElement).toHaveAttribute('data-theme', 'light')
    act(() => {
      matches = false
      listeners.forEach((listener) => listener())
    })
    expect(document.documentElement).toHaveClass('light')
    await user.click(screen.getByRole('button'))
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
  })
})
