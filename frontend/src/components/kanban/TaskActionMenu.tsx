import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { Task, TaskStatus } from '@/lib/api'

interface TaskActionMenuProps {
  task: Task
  position: { x: number; y: number }
  onClose: (restoreFocus: boolean) => void
  onOpenTask: () => void
  onMove?: (status: TaskStatus) => void
  onDelete?: () => void
}

const lanes: { status: TaskStatus; label: string }[] = [
  { status: 'planned', label: 'Planned' },
  { status: 'ongoing', label: 'Ongoing' },
  { status: 'done', label: 'Done' },
]

export function TaskActionMenu({ task, position, onClose, onOpenTask, onMove, onDelete }: TaskActionMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
    const dismiss = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) onClose(false)
    }
    const dismissOnScroll = () => onClose(false)
    document.addEventListener('pointerdown', dismiss)
    window.addEventListener('scroll', dismissOnScroll, true)
    window.addEventListener('resize', dismissOnScroll)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      window.removeEventListener('scroll', dismissOnScroll, true)
      window.removeEventListener('resize', dismissOnScroll)
    }
  }, [onClose])

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose(true)
      return
    }
    if (event.key === 'Tab') {
      onClose(false)
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    const next = event.key === 'Home' ? 0
      : event.key === 'End' ? items.length - 1
        : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
    items[next]?.focus()
  }

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Actions for #${task.number}`}
      className="kp-task-menu"
      style={{ left: Math.max(8, Math.min(position.x, window.innerWidth - 228)), top: Math.max(8, Math.min(position.y, window.innerHeight - 220)) }}
      onKeyDown={handleKeyDown}
    >
      <button type="button" role="menuitem" onClick={onOpenTask}>Open <kbd>↵</kbd></button>
      {onMove && <>
        <div className="kp-menu-separator" role="separator" />
        {lanes.filter(({ status }) => status !== task.status).map(({ status, label }) => (
          <button type="button" role="menuitem" key={status} onClick={() => onMove(status)}>Move to {label}</button>
        ))}
      </>}
      {onDelete && <>
        <div className="kp-menu-separator" role="separator" />
        <button type="button" role="menuitem" className="kp-menu-delete" onClick={onDelete}>Delete task</button>
      </>}
    </div>,
    document.body
  )
}
