import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { DragCancelEvent, DragEndEvent, DragOverEvent, DragStartEvent } from '@dnd-kit/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KanbanBoard } from './KanbanBoard'
import { TaskEventsProvider } from '@/contexts/TaskEventsContext'
import { api, type Task } from '@/lib/api'
import { useSettingsStore } from '@/stores/settingsStore'

const drag = vi.hoisted(() => ({
  start: undefined as ((event: DragStartEvent) => void) | undefined,
  over: undefined as ((event: DragOverEvent) => void) | undefined,
  end: undefined as ((event: DragEndEvent) => void) | undefined,
  cancel: undefined as ((event: DragCancelEvent) => void) | undefined,
}))

vi.mock('@dnd-kit/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@dnd-kit/core')>()
  return {
    ...actual,
    DndContext: ({ children, ...props }: React.ComponentProps<typeof actual.DndContext>) => {
      drag.start = props.onDragStart
      drag.over = props.onDragOver
      drag.end = props.onDragEnd
      drag.cancel = props.onDragCancel
      return <actual.DndContext {...props}>{children}</actual.DndContext>
    },
  }
})

vi.mock('@/lib/api', () => ({
  api: { tasks: { list: vi.fn(), updateOrder: vi.fn() } },
}))
vi.mock('@/components/workflow/WorkflowViewerPane', () => ({
  WorkflowViewerPane: () => null,
}))

function task(id: string, number: number, status: Task['status'], order: number, title: string, categories: string[] = []): Task {
  return {
    id, number, status, order, title, categories,
    description: '', priority: 'medium', assignees: [],
    createdAt: '2025-01-01T00:00:00Z', updatedAt: '2025-01-01T00:00:00Z',
  }
}

function event(activeId: string, overId: string | null): DragEndEvent {
  return {
    activatorEvent: new Event('pointerdown'),
    active: { id: activeId, data: { current: {} }, rect: { current: { initial: null, translated: null } } },
    collisions: null,
    delta: { x: 0, y: 0 },
    over: overId ? {
      id: overId, data: { current: {} }, disabled: false,
      rect: { top: 0, left: 0, right: 100, bottom: 100, width: 100, height: 100 },
    } : null,
  }
}

function setup(tasks: Task[], filter = '') {
  vi.mocked(api.tasks.list).mockResolvedValue(tasks)
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <TaskEventsProvider enabled={false}>{children}</TaskEventsProvider>
    </QueryClientProvider>
  )
  return { ...render(<KanbanBoard filter={filter} />, { wrapper }), queryClient }
}

describe('filtered board', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useSettingsStore.getState().updateSettings({ maxDoneTasksVisible: 2 })
  })

  afterEach(() => {
    cleanup()
    useSettingsStore.getState().resetSettings()
  })

  it('filters titles, numbers and categories without changing cached tasks, and clears', async () => {
    const tasks = [
      task('a', 12, 'planned', 1, 'Alpha task', ['Frontend']),
      task('b', 34, 'ongoing', 1, 'Beta task', ['backend']),
    ]
    const { rerender, queryClient } = setup(tasks, 'ALPHA')
    expect(await screen.findByText('Alpha task')).toBeInTheDocument()
    expect(screen.queryByText('Beta task')).not.toBeInTheDocument()
    expect(screen.getAllByText('No matching tasks on board')).toHaveLength(2)

    rerender(<KanbanBoard filter="#34" />)
    expect(screen.getByText('Beta task')).toBeInTheDocument()
    expect(screen.queryByText('Alpha task')).not.toBeInTheDocument()

    rerender(<KanbanBoard filter="FRONT" />)
    expect(screen.getByText('Alpha task')).toBeInTheDocument()
    rerender(<KanbanBoard filter="12" />)
    expect(screen.getByText('Alpha task')).toBeInTheDocument()
    expect(screen.queryByText('Beta task')).not.toBeInTheDocument()
    rerender(<KanbanBoard filter="nothing" />)
    expect(screen.getAllByText('No matching tasks on board')).toHaveLength(3)

    rerender(<KanbanBoard filter="" />)
    expect(screen.getByText('Alpha task')).toBeInTheDocument()
    expect(screen.getByText('Beta task')).toBeInTheDocument()
    expect(queryClient.getQueryData(['tasks'])).toEqual(tasks)
  })

  it('keeps archive membership based on full ordering when filtering and live data changes', async () => {
    const tasks = [
      task('1', 1, 'done', 1, 'First'),
      task('2', 2, 'done', 2, 'Second'),
      task('3', 3, 'done', 3, 'Needle in archive'),
    ]
    const user = userEvent.setup()
    const { queryClient, rerender } = setup(tasks, 'needle')
    const archiveButton = await screen.findByRole('button', { name: /view 1 archived task/i })
    expect(screen.getByText('Done').parentElement).toHaveTextContent('(1)')
    expect(screen.queryByText('Needle in archive')).not.toBeInTheDocument()
    await user.click(archiveButton)
    expect(within(screen.getByRole('dialog')).getByText('Needle in archive')).toBeInTheDocument()
    await user.keyboard('{Escape}')

    act(() => {
      queryClient.setQueryData(['tasks'], [
        task('0', 4, 'done', 1, 'Live matching task'),
        ...tasks.map((item) => ({ ...item, order: item.order + 1 })),
      ])
    })
    rerender(<KanbanBoard filter="second" />)
    expect(screen.queryByText('Second')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /view 1 archived task/i }))
    expect(within(screen.getByRole('dialog')).getByText('Second')).toBeInTheDocument()
  })

  it('reorders against the full list and never writes drag previews to the query cache', async () => {
    const tasks = [
      task('a', 1, 'planned', 2, 'Match A'),
      task('b', 2, 'planned', 3, 'Hidden'),
      task('c', 3, 'planned', 4, 'Match C'),
      task('d', 4, 'planned', 5, 'Hidden later'),
    ]
    vi.mocked(api.tasks.updateOrder).mockImplementation(() => new Promise(() => {}))
    const { queryClient } = setup(tasks, 'match')
    await screen.findByText('Match A')
    act(() => drag.start?.(event('a', 'a')))
    act(() => drag.over?.(event('a', 'c')))
    expect(queryClient.getQueryData(['tasks'])).toEqual(tasks)

    act(() => drag.end?.(event('a', 'c')))
    await waitFor(() => expect(api.tasks.updateOrder).toHaveBeenCalledWith('a', 3, 'planned', expect.any(String)))
    const ordered = queryClient.getQueryData<Task[]>(['tasks']) ?? []
    expect(ordered.map(({ id, order }) => [id, order])).toEqual([['b', 1], ['c', 2], ['a', 3], ['d', 4]])
  })

  it('moves past hidden cards using current live data, and cancels previews safely', async () => {
    const tasks = [
      task('a', 1, 'planned', 1, 'Match A'),
      task('b', 2, 'ongoing', 1, 'Hidden'),
      task('c', 3, 'ongoing', 2, 'Match C'),
    ]
    vi.mocked(api.tasks.updateOrder).mockImplementation(() => new Promise(() => {}))
    const { queryClient } = setup(tasks, 'match')
    await screen.findByText('Match A')
    act(() => drag.start?.(event('a', 'a')))
    act(() => drag.over?.(event('a', 'c')))
    act(() => drag.cancel?.(event('a', 'c')))
    expect(queryClient.getQueryData(['tasks'])).toEqual(tasks)
    expect(api.tasks.updateOrder).not.toHaveBeenCalled()

    act(() => drag.start?.(event('a', 'a')))
    act(() => drag.over?.(event('a', 'c')))
    const liveTasks = [
      tasks[0],
      task('new', 4, 'ongoing', 1, 'Live hidden'),
      { ...tasks[1], order: 2 },
      { ...tasks[2], order: 3 },
    ]
    act(() => queryClient.setQueryData(['tasks'], liveTasks))
    act(() => drag.end?.(event('a', 'c')))
    await waitFor(() => expect(api.tasks.updateOrder).toHaveBeenCalledWith('a', 3, 'ongoing', expect.any(String)))
    const ordered = queryClient.getQueryData<Task[]>(['tasks']) ?? []
    expect(ordered.map(({ id, order }) => [id, order])).toEqual([['new', 1], ['b', 2], ['a', 3], ['c', 4]])
  })

  it('does not discard a live update when a pending reorder fails', async () => {
    const tasks = [
      task('a', 1, 'planned', 1, 'Match A'),
      task('b', 2, 'planned', 2, 'Match B'),
    ]
    let rejectOrder: (reason: Error) => void = () => {}
    vi.mocked(api.tasks.updateOrder).mockImplementation(() => new Promise((_, reject) => {
      rejectOrder = reject
    }))
    const { queryClient } = setup(tasks, 'match')
    await screen.findByText('Match A')
    vi.mocked(api.tasks.list).mockImplementation(() => new Promise(() => {}))
    act(() => drag.start?.(event('a', 'a')))
    act(() => drag.over?.(event('a', 'b')))
    act(() => drag.end?.(event('a', 'b')))
    await waitFor(() => expect(api.tasks.updateOrder).toHaveBeenCalled())

    act(() => {
      queryClient.setQueryData<Task[]>(['tasks'], (current = []) => [
        ...current, task('live', 3, 'done', 1, 'Live task'),
      ])
    })
    await act(async () => rejectOrder(new Error('Reorder failed')))
    await waitFor(() => expect(api.tasks.list).toHaveBeenCalledTimes(2))
    expect(queryClient.getQueryData<Task[]>(['tasks'])?.map((item) => item.id)).toContain('live')
  })
})
