import { describe, it, expect } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DndContext, KeyboardSensor, MouseSensor, useSensor, useSensors } from '@dnd-kit/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { TaskCard } from './TaskCard'
import type { Task } from '@/lib/api'
import { TaskEventsProvider } from '@/contexts/TaskEventsContext'

const task: Task = {
  id: '1',
  number: 42,
  title: 'Test Task',
  description: 'Private description',
  status: 'planned',
  order: 1,
  priority: 'high',
  categories: ['feature', 'frontend'],
  assignees: ['alice'],
  createdAt: '2025-01-01T00:00:00Z',
  updatedAt: '2025-01-01T00:00:00Z',
}

function SortableCard({ value, compact = false }: { value: Task; compact?: boolean }) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] } })
  )
  return <DndContext sensors={sensors}><TaskCard task={value} compact={compact} /></DndContext>
}

function renderCard(value: Task, compact = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <TaskEventsProvider enabled={false}><SortableCard value={value} compact={compact} /></TaskEventsProvider>
    </QueryClientProvider>
  )
}

describe('TaskCard', () => {
  it('shows title, id, categories and high priority without description or assignees', () => {
    renderCard(task)
    const card = screen.getByRole('button', { name: 'Open task #42: Test Task' })
    for (const text of ['Test Task', '#42', 'High', 'feature', 'frontend']) {
      expect(within(card).getByText(text)).toBeInTheDocument()
    }
    expect(card).not.toHaveTextContent('Private description')
    expect(card).not.toHaveTextContent('alice')
  })

  it('shows low priority but omits medium priority', () => {
    const { rerender } = renderCard({ ...task, priority: 'low' })
    expect(screen.getByText('Low')).toBeInTheDocument()
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <TaskEventsProvider enabled={false}>
          <SortableCard value={{ ...task, priority: 'medium' }} />
        </TaskEventsProvider>
      </QueryClientProvider>
    )
    expect(screen.queryByText('Low')).not.toBeInTheDocument()
    expect(screen.queryByText('Medium')).not.toBeInTheDocument()
  })

  it('shows only title and id on compact done cards', () => {
    renderCard({ ...task, status: 'done' }, true)
    const card = screen.getByRole('button', { name: 'Open task #42: Test Task' })
    expect(card).toHaveTextContent('Test Task')
    expect(card).toHaveTextContent('#42')
    expect(card).not.toHaveTextContent('High')
    expect(card).not.toHaveTextContent('feature')
  })

  it('retains the full long title in the accessible name', () => {
    const title = 'A long task title '.repeat(20)
    renderCard({ ...task, title })
    expect(screen.getByRole('button', { name: `Open task #42: ${title.trim()}` })).toBeInTheDocument()
    expect(screen.getByText(title.trim())).toHaveClass('kp-task-title')
  })

  it.each(['click', 'Enter'])('opens the editor using %s', async (method) => {
    const user = userEvent.setup()
    renderCard(task)
    const card = screen.getByRole('button', { name: 'Open task #42: Test Task' })
    if (method === 'click') await user.click(card)
    else {
      card.focus()
      await user.keyboard('{Enter}')
    }
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByLabelText('Title')).toHaveValue('Test Task')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(card).toHaveFocus())
  })
})
