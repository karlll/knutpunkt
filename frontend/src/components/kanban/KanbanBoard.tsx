import { useState, useMemo, useRef } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type DropAnimation,
  defaultDropAnimationSideEffects,
} from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { KanbanColumn } from './KanbanColumn'
import { TaskCardPreview } from './TaskCard'
import { TaskDialog } from './TaskDialog'
import { DeleteTaskDialog } from './DeleteTaskDialog'
import { api, type Task, type TaskStatus } from '@/lib/api'
import { applyDragResult, type DragPosition } from './dndLogic'
import { matchesTaskFilter } from './taskFilter'
import { useSettings } from '@/hooks/useSettings'
import { useTaskEvents } from '@/contexts/taskEvents'
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts'
import { WorkflowViewerPane } from '@/components/workflow/WorkflowViewerPane'
import './kanban.css'

const COLUMNS: { status: TaskStatus; title: string }[] = [
  { status: 'planned', title: 'Planned' },
  { status: 'ongoing', title: 'Ongoing' },
  { status: 'done', title: 'Done' },
]

// Disable drop animation to prevent visual glitch where card slides back to original position
const dropAnimationConfig: DropAnimation = {
  duration: 0,
  sideEffects: defaultDropAnimationSideEffects({
    styles: {
      active: {
        opacity: '0',
      },
    },
  }),
}

/**
 * Extract the drag position from a dnd-kit event.
 * Returns null if the drop target is invalid.
 */
function getPositionFromTarget(
  tasks: Task[],
  overId: string | null,
): DragPosition | null {
  if (!overId) return null

  const validStatuses: TaskStatus[] = ['planned', 'ongoing', 'done']

  // Check if hovering/dropping over a column (empty space)
  if (validStatuses.includes(overId as TaskStatus)) {
    const status = overId as TaskStatus
    // Count tasks in this column to determine end position
    const tasksInColumn = tasks.filter((t) => t.status === status)
    return {
      targetStatus: status,
      targetOrder: tasksInColumn.length + 1, // Append at end (1-based)
    }
  }

  // Hovering/dropping over another task
  const targetTask = tasks.find((t) => t.id === overId)
  if (!targetTask) return null

  const column = tasks
    .filter((task) => task.status === targetTask.status)
    .sort((a, b) => a.order - b.order)
  return {
    targetStatus: targetTask.status,
    targetOrder: column.findIndex((task) => task.id === overId) + 1,
  }
}

interface KanbanBoardProps {
  createDialogOpen?: boolean
  onCreateDialogChange?: (open: boolean) => void
  filter?: string
}

interface MoveIntent {
  id: string
  number: number
  target: string
  targetStatus: TaskStatus
}

function getIntentPosition(tasks: Task[], intent: MoveIntent): DragPosition | null {
  const position = getPositionFromTarget(tasks, intent.target)
  return position?.targetStatus === intent.targetStatus ? position : null
}

export function KanbanBoard({ createDialogOpen = false, onCreateDialogChange, filter = '' }: KanbanBoardProps) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const [dragTarget, setDragTarget] = useState<string | null>(null)
  const [laneCreateStatus, setLaneCreateStatus] = useState<TaskStatus | null>(null)
  const [deleteTask, setDeleteTask] = useState<Task | null>(null)
  const [pendingMove, setPendingMove] = useState<MoveIntent | null>(null)
  const [failedMove, setFailedMove] = useState<MoveIntent | null>(null)
  const [moveUnavailable, setMoveUnavailable] = useState(false)
  const [syncFailed, setSyncFailed] = useState(false)
  const [slotHeight, setSlotHeight] = useState(56)
  const [keyboardDrag, setKeyboardDrag] = useState(false)
  const movePendingRef = useRef(false)
  const restoreMoveFocusRef = useRef(false)
  const refreshVersionRef = useRef(0)
  const boardRef = useRef<HTMLElement>(null)
  const queryClient = useQueryClient()
  const [settings] = useSettings()
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    })
  )

  // Access trackMutation for deduplication
  const { trackMutation } = useTaskEvents()

  // Keyboard shortcuts
  useKeyboardShortcuts(
    {
      n: () => onCreateDialogChange?.(true),
    },
    { enabled: !createDialogOpen && laneCreateStatus === null }
  )

  // Fetch all tasks
  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['tasks'],
    queryFn: () => api.tasks.list(),
  })

  const focusTask = (id: string, fallback = false) => {
    requestAnimationFrame(() => {
      const buttons = Array.from(boardRef.current?.querySelectorAll<HTMLButtonElement>('[data-task-id]') ?? [])
      const target = buttons.find((button) => button.dataset.taskId === id)
      const fallbackTarget = fallback ? buttons[0] ?? boardRef.current?.querySelector<HTMLButtonElement>('.kp-lane-add') : null
      const focusTarget = target ?? fallbackTarget
      focusTarget?.focus()
    })
  }

  const refreshTasks = async (version: number) => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const before = queryClient.getQueryData<Task[]>(['tasks'])
      const refreshed = await api.tasks.list()
      if (version !== refreshVersionRef.current) return false
      if (queryClient.getQueryData(['tasks']) === before) {
        queryClient.setQueryData(['tasks'], refreshed)
        return true
      }
    }
    throw new Error('Task data changed while refreshing')
  }

  const refreshAfterMove = async () => {
    try {
      if (!await refreshTasks(refreshVersionRef.current)) return
      setPendingMove(null)
      setSyncFailed(false)
      movePendingRef.current = false
    } catch {
      setSyncFailed(true)
    }
  }

  const updateTaskOrderMutation = useMutation({
    mutationFn: ({ intent, newOrder, newStatus }: {
      intent: MoveIntent
      newOrder: number
      newStatus: TaskStatus
    }) => {
      const clientMutationId = crypto.randomUUID()
      trackMutation(clientMutationId)
      return api.tasks.updateOrder(intent.id, newOrder, newStatus, clientMutationId)
    },
    onError: (_error, { intent }) => {
      const focused = document.activeElement
      const shouldRestoreFocus = restoreMoveFocusRef.current &&
        (focused === document.body || focused?.getAttribute('data-task-id') === intent.id)
      setPendingMove(null)
      setFailedMove(intent)
      setMoveUnavailable(false)
      movePendingRef.current = false
      if (shouldRestoreFocus) focusTask(intent.id)
      void refreshTasks(refreshVersionRef.current).catch((error: unknown) => {
        console.error('Failed to refresh tasks after move failure:', error)
      })
    },
    onSuccess: refreshAfterMove,
  })

  const moveTask = async (intent: MoveIntent, restoreFocus = false) => {
    if (movePendingRef.current) return
    movePendingRef.current = true
    restoreMoveFocusRef.current = restoreFocus
    refreshVersionRef.current += 1
    await queryClient.cancelQueries({ queryKey: ['tasks'] })
    const currentTasks = queryClient.getQueryData<Task[]>(['tasks']) ?? []
    const position = getIntentPosition(currentTasks, intent)
    const movedTasks = applyDragResult(currentTasks, intent.id, position)
    const moved = movedTasks.find((task) => task.id === intent.id)
    if (!position || !moved) {
      movePendingRef.current = false
      setFailedMove(intent)
      setMoveUnavailable(true)
      return
    }
    if (movedTasks === currentTasks) {
      movePendingRef.current = false
      setFailedMove(null)
      return
    }
    setFailedMove(null)
    setPendingMove(intent)
    updateTaskOrderMutation.mutate({ intent, newOrder: moved.order, newStatus: moved.status })
    if (restoreFocus) focusTask(intent.id)
  }

  const activeTask = tasks.find((task) => task.id === activeId) ?? null
  const displayedTasks = useMemo(
    () => pendingMove
      ? applyDragResult(tasks, pendingMove.id, getIntentPosition(tasks, pendingMove))
      : tasks,
    [tasks, pendingMove]
  )

  const tasksByStatus = useMemo(() => {
    return {
      planned: displayedTasks
        .filter((task) => task.status === 'planned')
        .sort((a, b) => a.order - b.order),
      ongoing: displayedTasks
        .filter((task) => task.status === 'ongoing')
        .sort((a, b) => a.order - b.order),
      done: displayedTasks
        .filter((task) => task.status === 'done')
        .sort((a, b) => a.order - b.order),
    }
  }, [displayedTasks])

  const dropSlot = useMemo(() => {
    if (!activeId || !dragTarget) return null
    const position = getPositionFromTarget(tasks, dragTarget)
    if (!position) return null
    const projected = applyDragResult(tasks, activeId, position)
    if (projected === tasks) return null
    const inLane = projected.filter((task) => task.status === position.targetStatus).sort((a, b) => a.order - b.order)
    const activeIndex = inLane.findIndex((task) => task.id === activeId)
    if (activeIndex < 0) return null
    const currentLane = tasksByStatus[position.targetStatus]
    const boardLane = position.targetStatus === 'done' ? currentLane.slice(0, settings.maxDoneTasksVisible) : currentLane
    const visibleIds = new Set(boardLane.filter((task) => matchesTaskFilter(task, filter)).map((task) => task.id))
    const next = inLane.slice(activeIndex + 1).find((task) => task.id !== activeId && visibleIds.has(task.id))
    return { status: position.targetStatus, beforeId: next?.id ?? null, height: slotHeight }
  }, [activeId, dragTarget, tasks, tasksByStatus, settings.maxDoneTasksVisible, filter, slotHeight])

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id))
    setKeyboardDrag(event.activatorEvent instanceof KeyboardEvent)
    setSlotHeight(event.active.rect.current.initial?.height ?? 56)
    setDragTarget(null)
  }

  const handleDragOver = (event: DragOverEvent) => {
    const target = event.over ? String(event.over.id) : null
    setDragTarget(target === String(event.active.id) ? null : target)
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const target = event.over ? String(event.over.id) : null
    const resolvedTarget = target === String(event.active.id) ? null : target
    const id = String(event.active.id)
    const currentTasks = queryClient.getQueryData<Task[]>(['tasks']) ?? tasks
    const movedTask = currentTasks.find((task) => task.id === id)
    const position = getPositionFromTarget(currentTasks, resolvedTarget)

    setActiveId(null)
    setKeyboardDrag(false)
    setDragTarget(null)

    if (!resolvedTarget || !movedTask) return
    if (!position) {
      setFailedMove({ id, number: movedTask.number, target: resolvedTarget, targetStatus: movedTask.status })
      setMoveUnavailable(true)
      return
    }
    void moveTask({ id, number: movedTask.number, target: resolvedTarget, targetStatus: position.targetStatus }, event.activatorEvent instanceof KeyboardEvent)
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center flex-1">
        <div className="text-lg text-muted-foreground">Loading tasks...</div>
      </div>
    )
  }
  return (
    <div className="relative flex-1 flex flex-col overflow-hidden">
      <main ref={boardRef} className="kp-board-main">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={() => {
            setActiveId(null)
            setKeyboardDrag(false)
            setDragTarget(null)
          }}
          accessibility={{
            screenReaderInstructions: {
              draggable: 'Press Space to lift, arrow keys to move, Space to drop, or Escape to cancel. Press Enter to open or Shift+F10 for actions.',
            },
            announcements: {
              onDragStart: ({ active }) => {
                const task = tasks.find((item) => item.id === String(active.id))
                return task ? `Lifted #${task.number}. Use arrow keys to move.` : undefined
              },
              onDragOver: ({ active, over }) => {
                const current = queryClient.getQueryData<Task[]>(['tasks']) ?? []
                const task = current.find((item) => item.id === String(active.id))
                const position = getPositionFromTarget(current, over ? String(over.id) : null)
                const lane = COLUMNS.find((column) => column.status === position?.targetStatus)?.title
                return task && position && lane ? `#${task.number} to ${lane}, position ${position.targetOrder}.` : undefined
              },
              onDragEnd: ({ active }) => {
                const task = tasks.find((item) => item.id === String(active.id))
                return task ? `Dropped #${task.number}.` : undefined
              },
              onDragCancel: ({ active }) => {
                const task = tasks.find((item) => item.id === String(active.id))
                return task ? `Move cancelled for #${task.number}.` : undefined
              },
            },
          }}
        >
          <div className="kp-board-grid">
            {COLUMNS.map((column) => (
              <KanbanColumn
                key={column.status}
                status={column.status}
                title={column.title}
                tasks={tasksByStatus[column.status]}
                filter={filter}
                maxVisibleTasks={column.status === 'done' ? settings.maxDoneTasksVisible : undefined}
                onCreateTask={setLaneCreateStatus}
                onMoveTask={(task, status) => { void moveTask({ id: task.id, number: task.number, target: status, targetStatus: status }, true) }}
                onDeleteTask={setDeleteTask}
                movingDisabled={pendingMove !== null}
                dropSlot={dropSlot?.status === column.status ? dropSlot : undefined}
              />
            ))}
          </div>

          <DragOverlay dropAnimation={dropAnimationConfig}>
            {activeTask ? <TaskCardPreview task={activeTask} keyboard={keyboardDrag} /> : null}
          </DragOverlay>
        </DndContext>
      </main>

      <WorkflowViewerPane />

      {failedMove && (
        <div className="kp-action-toast" role="alert">
          <span>{moveUnavailable
            ? `Couldn't move #${failedMove.number}. The destination is no longer available; choose a new one.`
            : `Couldn't move #${failedMove.number}. Check the server and try again.`}</span>
          {moveUnavailable
            ? <button type="button" onClick={() => setFailedMove(null)}>Dismiss</button>
            : <button type="button" onClick={() => { void moveTask(failedMove, true) }}>Try again</button>}
        </div>
      )}
      {syncFailed && (
        <div className="kp-action-toast" role="alert">
          <span>Moved #{pendingMove?.number}, but couldn't refresh the board.</span>
          <button type="button" onClick={() => { void refreshAfterMove() }}>Try again</button>
        </div>
      )}
      <DeleteTaskDialog task={deleteTask} open={deleteTask !== null} onOpenChange={(open) => {
        if (!open) {
          if (deleteTask) focusTask(deleteTask.id, true)
          setDeleteTask(null)
        }
      }} />

      {/* Create task dialog */}
      <TaskDialog
        mode="create"
        open={createDialogOpen || laneCreateStatus !== null}
        initialStatus={laneCreateStatus ?? 'planned'}
        onOpenChange={(open) => {
          if (laneCreateStatus !== null) {
            if (!open) setLaneCreateStatus(null)
          } else {
            onCreateDialogChange?.(open)
          }
        }}
      />
    </div>
  )
}
