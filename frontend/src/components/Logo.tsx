import { cn } from '@/lib/utils'
import { useResolvedTheme } from '@/hooks/useResolvedTheme'

type LogoSize = 'small' | 'medium' | 'large'

interface LogoProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'size'> {
  size?: LogoSize
}

const sizeMap: Record<LogoSize, string> = {
  small: 'h-6',
  medium: 'h-10',
  large: 'h-16',
}

export function Logo({ size = 'medium', className, ...props }: LogoProps) {
  const theme = useResolvedTheme()

  return (
    <img
      src={`/branding/knutpunkt-mark-${theme}.svg`}
      alt="Knutpunkt Logo"
      className={cn('w-auto', sizeMap[size], className)}
      {...props}
    />
  )
}
