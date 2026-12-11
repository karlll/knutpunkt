import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DndContext } from '@dnd-kit/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { KanbanColumn } from './KanbanColumn'
import type { Task } from '@/lib/api'
import { TaskEventsProvider } from '@/contexts/TaskEventsContext'

const tasks: Task[] = [1, 2, 3].map((number) => ({
  id: String(number),
  number,
  title: `Task ${number}`,
  description: '',
  status: 'done',
  order: number,
  priority: 'high',
  categories: ['feature'],
  assignees: [],
  createdAt: '2025-01-01T00:00:00Z',
  updatedAt: '2025-01-01T00:00:00Z',
}))

function renderColumn(column: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <TaskEventsProvider enabled={false}>
        <DndContext>{column}</DndContext>
      </TaskEventsProvider>
    </QueryClientProvider>
  )
}

describe('KanbanColumn', () => {
  it('renders tasks in order with an accessible count', () => {
    renderColumn(<KanbanColumn status="planned" title="Planned" tasks={tasks} />)
    const lane = screen.getByRole('region', { name: 'Planned, 3 tasks' })
    expect(within(lane).getAllByRole('button', { name: /Open task/ }).map((card) => card.getAttribute('aria-label')))
      .toEqual(['Open task #1: Task 1', 'Open task #2: Task 2', 'Open task #3: Task 3'])
  })

  it.each([
    ['planned', 'Planned', 'Nothing planned'],
    ['ongoing', 'Ongoing', 'Nothing in progress'],
    ['done', 'Done', 'Nothing completed'],
  ] as const)('shows an empty state and status indicator for %s', (status, title, message) => {
    const { container } = renderColumn(<KanbanColumn status={status} title={title} tasks={[]} />)
    expect(screen.getByRole('region', { name: `${title}, 0 tasks` })).toBeInTheDocument()
    expect(screen.getByText(message)).toBeInTheDocument()
    expect(container.querySelector(`.kp-status-${status}`)).toBeInTheDocument()
  })

  it('creates in the selected lane and has no done create button', async () => {
    const user = userEvent.setup()
    const onCreateTask = vi.fn()
    renderColumn(<><KanbanColumn status="planned" title="Planned" tasks={[]} onCreateTask={onCreateTask} /><KanbanColumn status="ongoing" title="Ongoing" tasks={[]} onCreateTask={onCreateTask} /><KanbanColumn status="done" title="Done" tasks={[]} onCreateTask={onCreateTask} /></>)
    await user.click(screen.getByRole('button', { name: 'Add task to Planned' }))
    await user.click(screen.getByRole('button', { name: 'Add task to Ongoing' }))
    expect(onCreateTask.mock.calls).toEqual([['planned'], ['ongoing']])
    expect(screen.queryByRole('button', { name: 'Add task to Done' })).not.toBeInTheDocument()
  })

  it('keeps archive membership when filtering, and counts matching archived tasks', async () => {
    const user = userEvent.setup()
    renderColumn(<KanbanColumn status="done" title="Done" tasks={tasks} maxVisibleTasks={2} filter="Task 3" />)
    const lane = screen.getByRole('region', { name: 'Done, 1 task' })
    expect(within(lane).getByText('No matching tasks on board')).toBeInTheDocument()
    expect(within(lane).queryByText('Task 3')).not.toBeInTheDocument()
    await user.click(within(lane).getByRole('button', { name: '1 archived' }))
    expect(within(screen.getByRole('dialog')).getByText('Task 3')).toBeInTheDocument()
  })
})
