import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

export type ResolvedTheme = 'light' | 'dark'
export type Theme = ResolvedTheme | 'system'

interface ThemeStore {
  theme: Theme
  setTheme: (theme: Theme) => void
  toggleTheme: () => void
}

export const useThemeStore = create<ThemeStore>()(
  persist(
    (set) => ({
      theme: 'system',
      setTheme: (theme) => set({ theme }),
      toggleTheme: () =>
        set((state) => ({
          theme: resolveTheme(state.theme) === 'dark' ? 'light' : 'dark',
        })),
    }),
    {
      name: 'knutpunkt-theme',
      storage: createJSONStorage(() =>
        typeof localStorage !== 'undefined'
          ? localStorage
          : {
              getItem: () => null,
              setItem: () => {},
              removeItem: () => {},
            }
      ),
    }
  )
)

export function resolveTheme(theme: Theme): ResolvedTheme {
  if (theme !== 'system') return theme
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}
