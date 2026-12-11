import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { KanbanBoard } from './KanbanBoard'
import { api } from '@/lib/api'
import type { Task } from '@/lib/api'
import { TaskEventsProvider } from '@/contexts/TaskEventsContext'
import userEvent from '@testing-library/user-event'

// Mock the API
vi.mock('@/lib/api', () => ({
  api: {
    tasks: {
      list: vi.fn(),
      updateStatus: vi.fn(),
      create: vi.fn(),
    },
  },
}))

// Mock the WorkflowViewerPane component
vi.mock('@/components/workflow/WorkflowViewerPane', () => ({
  WorkflowViewerPane: () => <div data-testid="workflow-viewer-pane">Workflow Viewer</div>,
}))

const mockTasks: Task[] = [
  {
    id: '1',
    number: 1,
    title: 'Planned Task',
    description: 'Test description',
    status: 'planned',
    order: 1,
    priority: 'high',
    categories: ['feature'],
    assignees: ['alice'],
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
  },
  {
    id: '2',
    number: 2,
    title: 'Ongoing Task',
    description: 'In progress',
    status: 'ongoing',
    order: 1,
    priority: 'medium',
    categories: ['bug'],
    assignees: ['bob'],
    createdAt: '2025-01-02T00:00:00Z',
    updatedAt: '2025-01-02T00:00:00Z',
  },
  {
    id: '3',
    number: 3,
    title: 'Done Task',
    description: 'Completed',
    status: 'done',
    order: 1,
    priority: 'low',
    categories: ['docs'],
    assignees: ['charlie'],
    createdAt: '2025-01-03T00:00:00Z',
    updatedAt: '2025-01-03T00:00:00Z',
  },
]

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  })
}

function renderWithQueryClient(component: React.ReactElement) {
  const queryClient = createTestQueryClient()
  return render(
    <QueryClientProvider client={queryClient}>
      <TaskEventsProvider enabled={false}>
        {component}
      </TaskEventsProvider>
    </QueryClientProvider>
  )
}

describe('KanbanBoard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('loading state', () => {
    it('shows loading message while fetching tasks', () => {
      vi.mocked(api.tasks.list).mockImplementation(
        () => new Promise(() => {}) // Never resolves
      )

      renderWithQueryClient(<KanbanBoard />)
      expect(screen.getByText('Loading tasks...')).toBeInTheDocument()
    })

    it('loading message has correct styling', () => {
      vi.mocked(api.tasks.list).mockImplementation(
        () => new Promise(() => {})
      )

      renderWithQueryClient(<KanbanBoard />)
      const loading = screen.getByText('Loading tasks...')
      expect(loading).toHaveClass('text-lg', 'text-muted-foreground')
    })

    it('centers loading message', () => {
      vi.mocked(api.tasks.list).mockImplementation(
        () => new Promise(() => {})
      )

      const { container } = renderWithQueryClient(<KanbanBoard />)
      const loadingContainer = container.querySelector('.flex.items-center.justify-center')
      expect(loadingContainer).toBeInTheDocument()
      expect(loadingContainer).toHaveClass('flex-1')
    })
  })

  describe('successful data loading', () => {
    beforeEach(() => {
      vi.mocked(api.tasks.list).mockResolvedValue(mockTasks)
    })

    it('renders all column titles', async () => {
      renderWithQueryClient(<KanbanBoard />)

      await waitFor(() => {
        expect(screen.getByText('Planned')).toBeInTheDocument()
        expect(screen.getByText('Ongoing')).toBeInTheDocument()
        expect(screen.getByText('Done')).toBeInTheDocument()
      })
    })

    it('distributes tasks to correct columns', async () => {
      renderWithQueryClient(<KanbanBoard />)

      await waitFor(() => {
        expect(screen.getByText('Planned Task')).toBeInTheDocument()
        expect(screen.getByText('Ongoing Task')).toBeInTheDocument()
        expect(screen.getByText('Done Task')).toBeInTheDocument()
      })
    })

    it('shows correct task count in each column', async () => {
      renderWithQueryClient(<KanbanBoard />)

      await waitFor(() => {
        expect(screen.getByRole('region', { name: 'Planned, 1 task' })).toBeInTheDocument()
        expect(screen.getByRole('region', { name: 'Ongoing, 1 task' })).toBeInTheDocument()
        expect(screen.getByRole('region', { name: 'Done, 1 task' })).toBeInTheDocument()
      })
    })

    it('handles empty columns', async () => {
      vi.mocked(api.tasks.list).mockResolvedValue([mockTasks[0]]) // Only planned task

      renderWithQueryClient(<KanbanBoard />)

      await waitFor(() => {
        expect(screen.getByRole('region', { name: 'Planned, 1 task' })).toBeInTheDocument()
        expect(screen.getByText('Nothing in progress')).toBeInTheDocument()
        expect(screen.getByText('Nothing completed')).toBeInTheDocument()
      })
    })
  })

  describe('layout', () => {
    beforeEach(() => {
      vi.mocked(api.tasks.list).mockResolvedValue(mockTasks)
    })

    it('uses flex layout to fill available space', async () => {
      const { container } = renderWithQueryClient(<KanbanBoard />)

      await waitFor(() => {
        const board = container.querySelector('.flex-1.flex.flex-col')
        expect(board).toBeInTheDocument()
      })
    })

    it('has horizontal scrolling for columns', async () => {
      const { container } = renderWithQueryClient(<KanbanBoard />)

      await waitFor(() => {
        const columnsContainer = container.querySelector('.kp-board-grid')
        expect(columnsContainer).toBeInTheDocument()
      })
    })

    it('has proper spacing between columns', async () => {
      const { container } = renderWithQueryClient(<KanbanBoard />)

      await waitFor(() => {
        const columnsContainer = container.querySelector('.kp-board-grid')
        expect(columnsContainer).toBeInTheDocument()
      })
    })

    it('has padding around board', async () => {
      const { container } = renderWithQueryClient(<KanbanBoard />)

      await waitFor(() => {
        const main = container.querySelector('main')
        expect(main).toHaveClass('kp-board-main')
      })
    })
  })

  describe('drag and drop context', () => {
    beforeEach(() => {
      vi.mocked(api.tasks.list).mockResolvedValue(mockTasks)
    })

    it('provides DndContext to columns', async () => {
      const { container } = renderWithQueryClient(<KanbanBoard />)

      await waitFor(() => {
        expect(container.querySelector('.kp-task-card[aria-roledescription="sortable"]')).toBeInTheDocument()
      })
    })

    it('renders columns in the board grid', async () => {
      const { container } = renderWithQueryClient(<KanbanBoard />)

      await waitFor(() => {
        const columnsContainer = container.querySelector('.kp-board-grid')
        expect(columnsContainer).toBeInTheDocument()
      })
    })
  })

  describe('task grouping', () => {
    beforeEach(() => {
      vi.mocked(api.tasks.list).mockResolvedValue(mockTasks)
    })

    it('groups tasks by status correctly', async () => {
      renderWithQueryClient(<KanbanBoard />)

      await waitFor(() => {
        // Verify each column has the right task
        const planned = screen.getByText('Planned Task')
        const ongoing = screen.getByText('Ongoing Task')
        const done = screen.getByText('Done Task')

        expect(planned).toBeInTheDocument()
        expect(ongoing).toBeInTheDocument()
        expect(done).toBeInTheDocument()
      })
    })

    it('handles multiple tasks in same column', async () => {
      const multiplePlannedTasks = [
        mockTasks[0],
        { ...mockTasks[0], id: '4', title: 'Another Planned Task' },
      ]
      vi.mocked(api.tasks.list).mockResolvedValue(multiplePlannedTasks)

      renderWithQueryClient(<KanbanBoard />)

      await waitFor(() => {
        expect(screen.getByText('Planned Task')).toBeInTheDocument()
        expect(screen.getByText('Another Planned Task')).toBeInTheDocument()
        expect(screen.getByRole('region', { name: 'Planned, 2 tasks' })).toBeInTheDocument()
      })
    })
  })

  describe('error handling', () => {
    it('handles API errors gracefully', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
      vi.mocked(api.tasks.list).mockRejectedValue(new Error('API Error'))

      renderWithQueryClient(<KanbanBoard />)

      // Should not crash
      await waitFor(() => {
        expect(screen.queryByText('Loading tasks...')).not.toBeInTheDocument()
      })

      consoleError.mockRestore()
    })
  })

  describe('empty state', () => {
    it('shows empty columns when no tasks exist', async () => {
      vi.mocked(api.tasks.list).mockResolvedValue([])

      renderWithQueryClient(<KanbanBoard />)

      await waitFor(() => {
        expect(screen.getByText('Nothing planned')).toBeInTheDocument()
        expect(screen.getByText('Nothing in progress')).toBeInTheDocument()
        expect(screen.getByText('Nothing completed')).toBeInTheDocument()
      })
    })

    it('shows zero count in all columns when empty', async () => {
      vi.mocked(api.tasks.list).mockResolvedValue([])

      renderWithQueryClient(<KanbanBoard />)

      await waitFor(() => {
        expect(screen.getAllByRole('region', { name: /0 tasks/ })).toHaveLength(3)
      })
    })
  })

  describe('integration', () => {
    beforeEach(() => {
      vi.mocked(api.tasks.list).mockResolvedValue(mockTasks)
    })

    it('renders complete board structure', async () => {
      const { container } = renderWithQueryClient(<KanbanBoard />)

      await waitFor(() => {
        // Should have main wrapper with flex-1
        expect(container.querySelector('.flex-1.flex.flex-col')).toBeInTheDocument()
        // Should have main section
        expect(container.querySelector('main')).toBeInTheDocument()
        // Should have three columns
        const columns = container.querySelectorAll('.kp-lane')
        expect(columns).toHaveLength(3)
      })
    })
  })

  describe('lane creation', () => {
    beforeEach(() => {
      vi.mocked(api.tasks.list).mockResolvedValue(mockTasks)
      vi.mocked(api.tasks.create).mockResolvedValue(mockTasks[0])
    })

    it.each([
      ['Planned', 'planned'],
      ['Ongoing', 'ongoing'],
    ])('submits a task created from %s with status %s', async (lane, status) => {
      const user = userEvent.setup()
      renderWithQueryClient(<KanbanBoard />)
      await user.click(await screen.findByRole('button', { name: `Add task to ${lane}` }))
      await user.click(screen.getByRole('button', { name: 'Create task' }))
      await waitFor(() => expect(api.tasks.create).toHaveBeenCalledWith(
        expect.objectContaining({ status }), expect.any(String)
      ))
    })

    it('defaults the header create dialog to planned', async () => {
      const user = userEvent.setup()
      renderWithQueryClient(<KanbanBoard createDialogOpen onCreateDialogChange={vi.fn()} />)
      await user.click(await screen.findByRole('button', { name: 'Create task' }))
      await waitFor(() => expect(api.tasks.create).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'planned' }), expect.any(String)
      ))
    })
  })

  describe('keyboard shortcuts', () => {
    beforeEach(() => {
      vi.mocked(api.tasks.list).mockResolvedValue(mockTasks)
    })

    it('opens create task dialog when pressing "n" key', async () => {
      const user = userEvent.setup()
      const onCreateDialogChange = vi.fn()
      renderWithQueryClient(<KanbanBoard onCreateDialogChange={onCreateDialogChange} />)

      await waitFor(() => {
        expect(screen.getByText('Planned')).toBeInTheDocument()
      })

      // Press 'n' key
      await user.keyboard('n')

      // onCreateDialogChange should be called with true
      expect(onCreateDialogChange).toHaveBeenCalledWith(true)
    })

    it('opens create task dialog when pressing "N" (uppercase)', async () => {
      const user = userEvent.setup()
      const onCreateDialogChange = vi.fn()
      renderWithQueryClient(<KanbanBoard onCreateDialogChange={onCreateDialogChange} />)

      await waitFor(() => {
        expect(screen.getByText('Planned')).toBeInTheDocument()
      })

      // Press 'N' key (uppercase)
      await user.keyboard('N')

      // onCreateDialogChange should be called with true
      expect(onCreateDialogChange).toHaveBeenCalledWith(true)
    })

    it('does not open dialog when "n" is pressed while dialog is already open', async () => {
      const user = userEvent.setup()
      const onCreateDialogChange = vi.fn()
      renderWithQueryClient(<KanbanBoard createDialogOpen={true} onCreateDialogChange={onCreateDialogChange} />)

      await waitFor(() => {
        expect(screen.getByText('Planned', { selector: 'h2' })).toBeInTheDocument()
      })

      await waitFor(() => {
        expect(screen.getByText('New task')).toBeInTheDocument()
      })

      // Press 'n' while dialog is already open
      await user.keyboard('n')

      // onCreateDialogChange should not be called because shortcuts are disabled when dialog is open
      expect(onCreateDialogChange).not.toHaveBeenCalled()
    })

    it('does not open create while a task editor button has focus', async () => {
      const user = userEvent.setup()
      const onCreateDialogChange = vi.fn()
      renderWithQueryClient(<KanbanBoard onCreateDialogChange={onCreateDialogChange} />)
      await user.click(await screen.findByRole('button', { name: /Open task #1/ }))
      await user.click(screen.getByRole('tab', { name: 'Preview' }))
      await user.keyboard('n')
      expect(onCreateDialogChange).not.toHaveBeenCalled()
    })

    it('does not trigger shortcut when typing in an input field', async () => {
      const user = userEvent.setup()
      const onCreateDialogChange = vi.fn()
      renderWithQueryClient(
        <KanbanBoard createDialogOpen={true} onCreateDialogChange={onCreateDialogChange} />
      )

      await waitFor(() => {
        expect(screen.getByText('Planned', { selector: 'h2' })).toBeInTheDocument()
      })

      await waitFor(() => {
        expect(screen.getByText('New task')).toBeInTheDocument()
      })

      // Find the title input and type 'n'
      const titleInput = screen.getByLabelText('Title')
      await user.click(titleInput)
      await user.clear(titleInput)
      await user.type(titleInput, 'new task')

      // The text should be in the input (shortcut didn't interfere)
      expect(titleInput).toHaveValue('new task')

      // onCreateDialogChange should not be called because we're typing in an input
      expect(onCreateDialogChange).not.toHaveBeenCalled()
    })

    it('does not trigger shortcut with modifier keys', async () => {
      const user = userEvent.setup()
      const onCreateDialogChange = vi.fn()
      renderWithQueryClient(<KanbanBoard onCreateDialogChange={onCreateDialogChange} />)

      await waitFor(() => {
        expect(screen.getByText('Planned')).toBeInTheDocument()
      })

      // Press Ctrl+N (should not trigger)
      await user.keyboard('{Control>}n{/Control}')

      // onCreateDialogChange should not be called with modifier keys
      expect(onCreateDialogChange).not.toHaveBeenCalled()
    })
  })
})
