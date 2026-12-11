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
import { api, type Task, type TaskStatus } from '@/lib/api'
import { applyDragResult, type DragPosition } from './dndLogic'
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

export function KanbanBoard({ createDialogOpen = false, onCreateDialogChange, filter = '' }: KanbanBoardProps) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const [dragTarget, setDragTarget] = useState<string | null>(null)
  const [laneCreateStatus, setLaneCreateStatus] = useState<TaskStatus | null>(null)
  const dragTargetRef = useRef<string | null>(null)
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

  // Mutation for updating task order (and optionally status)
  const updateTaskOrderMutation = useMutation({
    mutationFn: ({
      id,
      newOrder,
      newStatus,
      clientMutationId,
    }: {
      id: string
      newOrder: number
      newStatus?: TaskStatus
      clientMutationId: string
      position: DragPosition
    }) => {
      // Track this mutation to skip the SSE event when it arrives
      trackMutation(clientMutationId)
      return api.tasks.updateOrder(id, newOrder, newStatus, clientMutationId)
    },
    onMutate: async ({ id, position }) => {
      // Cancel any outgoing refetches to prevent race conditions
      await queryClient.cancelQueries({ queryKey: ['tasks'] })
      // Snapshot previous state for rollback on error
      const previousTasks = queryClient.getQueryData<Task[]>(['tasks'])
      const optimisticTasks = previousTasks
        ? queryClient.setQueryData(['tasks'], applyDragResult(previousTasks, id, position))
        : undefined
      return { previousTasks, optimisticTasks }
    },
    onError: (_err, _variables, context) => {
      // Rollback on error
      if (context?.previousTasks && queryClient.getQueryData(['tasks']) === context.optimisticTasks) {
        queryClient.setQueryData(['tasks'], context.previousTasks)
      }
    },
    onSettled: () => {
      // Refetch to sync with backend
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
    },
  })

  const activeTask = tasks.find((task) => task.id === activeId) ?? null
  const previewTasks = useMemo(
    () => activeId && dragTarget
      ? applyDragResult(tasks, activeId, getPositionFromTarget(tasks, dragTarget))
      : tasks,
    [tasks, activeId, dragTarget]
  )

  // Group the complete preview by status before applying the display filter.
  const tasksByStatus = useMemo(() => {
    return {
      planned: previewTasks
        .filter((task) => task.status === 'planned')
        .sort((a, b) => a.order - b.order),
      ongoing: previewTasks
        .filter((task) => task.status === 'ongoing')
        .sort((a, b) => a.order - b.order),
      done: previewTasks
        .filter((task) => task.status === 'done')
        .sort((a, b) => a.order - b.order),
    }
  }, [previewTasks])

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id))
    dragTargetRef.current = null
    setDragTarget(null)
  }

  const handleDragOver = (event: DragOverEvent) => {
    const target = event.over ? String(event.over.id) : null
    if (target === String(event.active.id)) return
    dragTargetRef.current = target
    setDragTarget(target)
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const target = event.over ? String(event.over.id) : null
    const resolvedTarget = target === String(event.active.id) ? dragTargetRef.current : target
    const currentTasks = queryClient.getQueryData<Task[]>(['tasks']) ?? tasks
    const position = getPositionFromTarget(currentTasks, resolvedTarget)
    const activeId = String(event.active.id)
    const newTasks = applyDragResult(currentTasks, activeId, position)
    const movedTask = newTasks.find((t) => t.id === activeId)

    setActiveId(null)
    setDragTarget(null)
    dragTargetRef.current = null

    if (!position || newTasks === currentTasks || !movedTask) return

    updateTaskOrderMutation.mutate({
      id: activeId,
      newOrder: movedTask.order,
      newStatus: movedTask.status,
      clientMutationId: crypto.randomUUID(),
      position,
    })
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
      <main className="kp-board-main">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={() => {
            setActiveId(null)
            setDragTarget(null)
            dragTargetRef.current = null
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
              />
            ))}
          </div>

          <DragOverlay dropAnimation={dropAnimationConfig}>
            {activeTask ? <TaskCardPreview task={activeTask} /> : null}
          </DragOverlay>
        </DndContext>
      </main>

      <WorkflowViewerPane />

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
