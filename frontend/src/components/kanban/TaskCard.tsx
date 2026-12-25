import { useCallback, useRef, useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { MoreHorizontal } from 'lucide-react'
import type { Task, TaskStatus } from '@/lib/api'
import { TaskDialog } from './TaskDialog'
import { TaskActionMenu } from './TaskActionMenu'
import './kanban.css'

interface TaskCardProps {
  task: Task
  compact?: boolean
  onMove?: (task: Task, status: TaskStatus) => void
  onDelete?: (task: Task) => void
  movingDisabled?: boolean
}

function CardContent({ task, compact }: { task: Task; compact: boolean }) {
  return (
    <>
      <span className="kp-task-title">{task.title}</span>
      <span className="kp-task-meta">
        <span className="kp-task-id">#{task.number}</span>
        {!compact && task.priority !== 'medium' && (
          <span className={`kp-task-chip kp-task-priority-${task.priority}`}>
            {task.priority === 'high' ? 'High' : 'Low'}
          </span>
        )}
        {!compact && task.categories.map((category) => (
          <span key={category} className="kp-task-chip">{category}</span>
        ))}
      </span>
    </>
  )
}

export function TaskCardPreview({ task, keyboard = false }: { task: Task; keyboard?: boolean }) {
  return (
    <div className={`kp-task-card kp-task-preview${keyboard ? ' kp-keyboard-drag' : ''}`} aria-hidden="true">
      <CardContent task={task} compact={task.status === 'done'} />
    </div>
  )
}

export function TaskCard({ task, compact = false, onMove, onDelete, movingDisabled = false }: TaskCardProps) {
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [menuPosition, setMenuPosition] = useState<{ x: number; y: number } | null>(null)
  const cardRef = useRef<HTMLButtonElement>(null)
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    disabled: movingDisabled,
    animateLayoutChanges: () => false,
  })

  const closeMenu = useCallback((restoreFocus: boolean) => {
    setMenuPosition(null)
    if (restoreFocus) cardRef.current?.focus()
  }, [])

  const openMenuAtCard = () => {
    const rect = cardRef.current?.getBoundingClientRect()
    if (rect) setMenuPosition({ x: rect.left, y: rect.bottom })
  }

  return (
    <>
      <div
        ref={setNodeRef}
        className="kp-task-shell"
        style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 }}
      >
        <button
          ref={(node) => { cardRef.current = node; setActivatorNodeRef(node) }}
          type="button"
          className="kp-task-card"
          data-task-id={task.id}
          {...attributes}
          {...listeners}
          aria-label={`Open task #${task.number}: ${task.title}`}
          onClick={() => setEditDialogOpen(true)}
          onContextMenu={(event) => {
            event.preventDefault()
            setMenuPosition({ x: event.clientX, y: event.clientY })
          }}
          onKeyDown={(event) => {
            if (event.key === 'F10' && event.shiftKey) {
              event.preventDefault()
              openMenuAtCard()
              return
            }
            listeners?.onKeyDown?.(event)
          }}
        >
          <CardContent task={task} compact={compact} />
        </button>
        <button type="button" className="kp-task-actions" aria-label={`Actions for #${task.number}`} onClick={openMenuAtCard}>
          <MoreHorizontal size={18} aria-hidden="true" />
        </button>
      </div>
      {menuPosition && (
        <TaskActionMenu
          task={task}
          position={menuPosition}
          onClose={closeMenu}
          onOpenTask={() => { closeMenu(false); setEditDialogOpen(true) }}
          onMove={onMove && ((status) => { closeMenu(false); onMove(task, status) })}
          onDelete={onDelete && (() => { closeMenu(false); onDelete(task) })}
        />
      )}
      <TaskDialog
        mode="edit"
        task={task}
        open={editDialogOpen}
        onOpenChange={(open) => {
          setEditDialogOpen(open)
          if (!open) requestAnimationFrame(() => cardRef.current?.focus())
        }}
      />
    </>
  )
}
