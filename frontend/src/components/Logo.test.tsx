import { beforeEach, describe, expect, it } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { Logo } from './Logo'
import { useThemeStore } from '@/stores/themeStore'

describe('Logo', () => {
  beforeEach(() => useThemeStore.setState({ theme: 'light' }))

  it('uses the supplied mark for the selected theme', () => {
    const { rerender } = render(<Logo size="small" />)
    const logo = screen.getByRole('img', { name: 'Knutpunkt Logo' })
    expect(logo).toHaveAttribute('src', '/branding/knutpunkt-mark-light.svg')
    expect(logo).toHaveClass('h-6')
    act(() => useThemeStore.setState({ theme: 'dark' }))
    rerender(<Logo size="small" />)
    expect(logo).toHaveAttribute('src', '/branding/knutpunkt-mark-dark.svg')
  })
})
