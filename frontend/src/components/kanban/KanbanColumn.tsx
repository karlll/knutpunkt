import { Fragment, useState } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Archive, Check, Plus } from 'lucide-react'
import { TaskCard } from './TaskCard'
import { ArchiveDialog } from './ArchiveDialog'
import { matchesTaskFilter } from './taskFilter'
import type { Task, TaskStatus } from '@/lib/api'
import './kanban.css'

interface KanbanColumnProps {
  status: TaskStatus
  tasks: Task[]
  title: string
  maxVisibleTasks?: number
  filter?: string
  onCreateTask?: (status: TaskStatus) => void
  onMoveTask?: (task: Task, status: TaskStatus) => void
  onDeleteTask?: (task: Task) => void
  movingDisabled?: boolean
  dropSlot?: { beforeId: string | null; height: number }
}

const emptyMessages: Record<TaskStatus, { title: string; hint: string }> = {
  planned: { title: 'Nothing planned', hint: 'Create a task to get started' },
  ongoing: { title: 'Nothing in progress', hint: 'Drag a card here to start it' },
  done: { title: 'Nothing completed', hint: 'Drag a card here when it is complete' },
}

export function KanbanColumn({ status, tasks, title, maxVisibleTasks, filter = '', onCreateTask, onMoveTask, onDeleteTask, movingDisabled, dropSlot }: KanbanColumnProps) {
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false)
  const { setNodeRef } = useDroppable({ id: status })
  const boardTasks = maxVisibleTasks ? tasks.slice(0, maxVisibleTasks) : tasks
  const overflowTasks = maxVisibleTasks ? tasks.slice(maxVisibleTasks) : []
  const visibleTasks = boardTasks.filter((task) => matchesTaskFilter(task, filter))
  const archivedTasks = overflowTasks.filter((task) => matchesTaskFilter(task, filter))
  const count = visibleTasks.length + archivedTasks.length

  return (
    <>
      <section className="kp-lane" aria-label={`${title}, ${count} ${count === 1 ? 'task' : 'tasks'}`}>
        <div className="kp-lane-header">
          <span className={`kp-status-dot kp-status-${status}`} aria-hidden="true">
            {status === 'done' && <Check size={9} strokeWidth={3} />}
          </span>
          <h2>{title}</h2>
          <span className="kp-lane-count">{count}</span>
          {status !== 'done' && (
            <button
              type="button"
              className="kp-lane-add"
              aria-label={`Add task to ${title}`}
              onClick={() => onCreateTask?.(status)}
              disabled={!onCreateTask}
            >
              <Plus size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        <div ref={setNodeRef} className="kp-lane-list">
          <SortableContext items={visibleTasks.map((task) => task.id)} strategy={verticalListSortingStrategy}>
            {visibleTasks.map((task) => (
              <Fragment key={task.id}>
                {dropSlot?.beforeId === task.id && <div className="kp-drop-slot" style={{ height: dropSlot.height }} aria-hidden="true" />}
                <TaskCard task={task} compact={status === 'done'} onMove={movingDisabled ? undefined : onMoveTask} onDelete={onDeleteTask} movingDisabled={movingDisabled} />
              </Fragment>
            ))}
            {dropSlot?.beforeId === null && <div className="kp-drop-slot" style={{ height: dropSlot.height }} aria-hidden="true" />}
          </SortableContext>
          {visibleTasks.length === 0 && !dropSlot && (
            <div className="kp-lane-empty">
              <span>{filter.trim() ? 'No matching tasks on board' : emptyMessages[status].title}</span>
              <span>{filter.trim() ? 'Try a different filter' : emptyMessages[status].hint}</span>
            </div>
          )}
        </div>
        {archivedTasks.length > 0 && (
          <button type="button" className="kp-lane-archive" onClick={() => setArchiveDialogOpen(true)}>
            <Archive size={16} aria-hidden="true" />
            {archivedTasks.length} archived
          </button>
        )}
      </section>
      <ArchiveDialog tasks={archivedTasks} open={archiveDialogOpen} onOpenChange={setArchiveDialogOpen} />
    </>
  )
}
