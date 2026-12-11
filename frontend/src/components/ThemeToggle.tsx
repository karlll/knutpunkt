import { Button } from '@/components/ui/button'
import { Moon, Sun } from 'lucide-react'
import { useThemeStore } from '@/stores/themeStore'
import { useResolvedTheme } from '@/hooks/useResolvedTheme'

export function ThemeToggle() {
  const theme = useResolvedTheme()
  const toggleTheme = useThemeStore((state) => state.toggleTheme)

  const isDark = theme === 'dark'

  return (
    <Button
      variant="outline"
      size="icon"
      onClick={toggleTheme}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {isDark ? <Sun/> : <Moon />}
    </Button>
  )
}
