import { beforeEach, describe, expect, it } from 'vitest'
import { act } from '@testing-library/react'
import { useThemeStore } from './themeStore'

describe('theme persistence', () => {
  beforeEach(() => {
    localStorage.clear()
    useThemeStore.setState({ theme: 'system' })
  })

  it('keeps existing explicit light and dark preferences when rehydrating', async () => {
    for (const theme of ['light', 'dark'] as const) {
      localStorage.setItem('knutpunkt-theme', JSON.stringify({ state: { theme }, version: 0 }))
      await act(() => useThemeStore.persist.rehydrate())
      expect(useThemeStore.getState().theme).toBe(theme)
    }
  })

  it('persists the system preference', () => {
    useThemeStore.getState().setTheme('system')
    expect(JSON.parse(localStorage.getItem('knutpunkt-theme')!).state.theme).toBe('system')
  })
})
