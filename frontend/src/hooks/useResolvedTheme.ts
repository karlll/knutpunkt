import { useEffect, useSyncExternalStore } from 'react'
import { useThemeStore, type ResolvedTheme } from '@/stores/themeStore'

const query = '(prefers-color-scheme: dark)'

function subscribe(onChange: () => void) {
  const media = window.matchMedia?.(query)
  media?.addEventListener('change', onChange)
  return () => media?.removeEventListener('change', onChange)
}

function getSystemTheme(): ResolvedTheme {
  return window.matchMedia?.(query).matches ? 'dark' : 'light'
}

export function useResolvedTheme(): ResolvedTheme {
  const theme = useThemeStore((state) => state.theme)
  const systemTheme = useSyncExternalStore<ResolvedTheme>(subscribe, getSystemTheme, () => 'light')
  return theme === 'system' ? systemTheme : theme
}

export function useApplyTheme() {
  const theme = useThemeStore((state) => state.theme)
  const resolvedTheme = useResolvedTheme()

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'system') {
      delete root.dataset.theme
    } else {
      root.dataset.theme = theme
    }
    root.classList.toggle('dark', resolvedTheme === 'dark')
    root.classList.toggle('light', resolvedTheme === 'light')
  }, [theme, resolvedTheme])
}
