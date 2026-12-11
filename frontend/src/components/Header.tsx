import { useEffect, useRef, useState } from 'react'
import { Logo } from './Logo'
import { SettingsDialog } from './SettingsDialog'
import { Button } from './ui/button'
import { GitBranch, Plus, Search, Settings, Terminal } from 'lucide-react'
import { cn } from '@/lib/utils'
import './Header.css'

interface HeaderProps extends React.HTMLAttributes<HTMLElement> {
  title?: string
  projectPath?: string
  showLogo?: boolean
  onCreateTask?: () => void
  onOpenWorkflow?: () => void
  onOpenTerminal?: () => void
  terminalEnabled?: boolean
}

export function Header({
  title = 'Knutpunkt',
  projectPath,
  showLogo = true,
  onCreateTask,
  onOpenWorkflow,
  onOpenTerminal,
  terminalEnabled = false,
  className,
  ...props
}: HeaderProps) {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const filterRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.defaultPrevented || event.isComposing ||
          event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return

      const target = event.target
      if (target instanceof Element && target.closest(
        'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="dialog"], [role="alertdialog"]'
      )) return
      if (document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')) return

      event.preventDefault()
      filterRef.current?.focus()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const pathSplit = projectPath ? Math.max(0, projectPath.length - 16) : 0

  return (
    <>
      <header
        className={cn('sticky top-0 z-50 w-full border-b border-border bg-background', className)}
        {...props}
      >
        <div className="kp-header-layout flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="kp-header-identity flex min-w-0 items-center gap-2">
            {showLogo && (
              <div className="flex shrink-0 items-center gap-2.5">
                <Logo size="small" className="h-[30px]" />
                <span className="kp-header-label text-[17px] font-semibold tracking-[-0.02em]">knutpunkt</span>
                <span className="text-[22px] font-light text-border" aria-hidden="true">/</span>
              </div>
            )}
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="truncate text-[15px] font-semibold" title={title}>{title}</h1>
              {projectPath && (
                <span
                  className="kp-header-path min-w-0 max-w-[180px] items-center font-mono text-xs text-muted-foreground"
                  title={projectPath}
                  aria-label={projectPath}
                >
                  <span className="min-w-0 truncate" aria-hidden="true">{projectPath.slice(0, pathSplit)}</span>
                  <span className="shrink-0" aria-hidden="true">{projectPath.slice(pathSplit)}</span>
                </span>
              )}
            </div>
          </div>

          <label className="kp-header-filter flex h-10 min-w-0 items-center gap-2 rounded-lg border border-border bg-card px-3 text-muted-foreground focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="sr-only">Filter tasks</span>
            <input
              ref={filterRef}
              className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none"
              placeholder="Filter by title, #id or tag"
              aria-label="Filter tasks"
              readOnly
              aria-describedby="filter-availability"
              title="Task filtering is not available yet"
            />
            <span id="filter-availability" className="text-xs">Soon<span className="sr-only">: task filtering is not available yet.</span></span>
            <kbd className="rounded border border-border px-1 font-mono text-xs" aria-hidden="true">/</kbd>
          </label>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            {onOpenWorkflow && (
              <Button variant="outline" onClick={onOpenWorkflow} aria-label="Workflows" className="h-10 rounded-lg bg-card px-3 shadow-none">
                <GitBranch aria-hidden="true" />
                <span className="kp-header-label">Workflows</span>
              </Button>
            )}
            {terminalEnabled && onOpenTerminal && (
              <Button variant="outline" size="icon" onClick={onOpenTerminal} title="Open Terminal" aria-label="Open Terminal" className="h-10 w-10 rounded-lg bg-card shadow-none">
                <Terminal aria-hidden="true" />
              </Button>
            )}
            <Button variant="outline" size="icon" onClick={() => setSettingsOpen(true)} title="Board settings" aria-label="Board settings" className="h-10 w-10 rounded-lg bg-card shadow-none">
              <Settings aria-hidden="true" />
            </Button>
            {onCreateTask && (
              <Button onClick={onCreateTask} title="Create new task" aria-label="New task" className="h-10 rounded-lg px-3 shadow-none">
                <Plus aria-hidden="true" />
                <span className="kp-header-label">New task</span>
              </Button>
            )}
          </div>
        </div>
      </header>

      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
    </>
  )
}
