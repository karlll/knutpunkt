import { useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Task } from '@/lib/api'
import { TaskDialog } from './TaskDialog'
import './kanban.css'

interface TaskCardProps {
  task: Task
  compact?: boolean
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

export function TaskCardPreview({ task }: { task: Task }) {
  return (
    <div className="kp-task-card kp-task-preview" aria-hidden="true">
      <CardContent task={task} compact={task.status === 'done'} />
    </div>
  )
}

export function TaskCard({ task, compact = false }: TaskCardProps) {
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    animateLayoutChanges: () => false,
  })

  return (
    <>
      <button
        ref={setNodeRef}
        type="button"
        className="kp-task-card"
        style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 }}
        {...attributes}
        {...listeners}
        aria-label={`Open task #${task.number}: ${task.title}`}
        onClick={() => setEditDialogOpen(true)}
      >
        <CardContent task={task} compact={compact} />
      </button>
      <TaskDialog
        mode="edit"
        task={task}
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
      />
    </>
  )
}
