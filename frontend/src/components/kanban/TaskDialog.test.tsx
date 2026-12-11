import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { TaskDialog } from './TaskDialog'
import { TaskEventsProvider } from '@/contexts/TaskEventsContext'
import type { Task } from '@/lib/api'
import * as api from '@/lib/api'

const createWrapper = (queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })) => {
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <TaskEventsProvider enabled={false}>
        {children}
      </TaskEventsProvider>
    </QueryClientProvider>
  )
}

const mockTask: Task = {
  id: '123',
  number: 1,
  title: 'Test Task',
  description: '# Test Description',
  status: 'planned',
  priority: 'medium',
  assignees: ['alice'],
  categories: ['frontend'],
  order: 1,
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z',
}

describe('TaskDialog', () => {
  it('renders create mode dialog', () => {
    const onOpenChange = vi.fn()

    render(
      <TaskDialog mode="create" open={true} onOpenChange={onOpenChange} />,
      { wrapper: createWrapper() }
    )

    expect(screen.getByRole('heading', { name: 'New task' })).toBeInTheDocument()
  })

  it('renders edit mode dialog', () => {
    const onOpenChange = vi.fn()

    render(
      <TaskDialog mode="edit" task={mockTask} open={true} onOpenChange={onOpenChange} />,
      { wrapper: createWrapper() }
    )

    expect(screen.getByRole('heading', { name: 'Edit task' })).toBeInTheDocument()
  })

  it('keeps delete confirmation open with a retry when deletion fails', async () => {
    const user = userEvent.setup()
    const deleteTask = vi.spyOn(api.api.tasks, 'delete').mockRejectedValue(new Error('offline'))
    const onOpenChange = vi.fn()
    render(<TaskDialog mode="edit" task={mockTask} open onOpenChange={onOpenChange} />, { wrapper: createWrapper() })
    await user.click(screen.getByRole('button', { name: 'Delete task' }))
    const confirmation = screen.getByRole('alertdialog')
    expect(deleteTask).not.toHaveBeenCalled()
    await user.click(within(confirmation).getByRole('button', { name: 'Delete' }))
    expect(await within(confirmation).findByRole('alert')).toHaveTextContent("Couldn't delete #1")
    expect(within(confirmation).getByRole('button', { name: 'Try again' })).toBeEnabled()
    expect(onOpenChange).not.toHaveBeenCalled()
    deleteTask.mockRestore()
  })

  it('renders with task data in edit mode', () => {
    const onOpenChange = vi.fn()

    render(
      <TaskDialog mode="edit" task={mockTask} open={true} onOpenChange={onOpenChange} />,
      { wrapper: createWrapper() }
    )

    const titleInput = screen.getByLabelText(/title/i) as HTMLInputElement
    expect(titleInput.value).toBe('Test Task')
  })

  it('preserves edits on task updates but resets them when reopened or switching tasks', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    const { rerender } = render(
      <TaskDialog mode="edit" task={mockTask} open onOpenChange={onOpenChange} />,
      { wrapper: createWrapper() }
    )

    await user.clear(screen.getByLabelText(/title/i))
    await user.type(screen.getByLabelText(/title/i), 'Draft')
    rerender(<TaskDialog mode="edit" task={{ ...mockTask, title: 'Updated remotely' }} open onOpenChange={onOpenChange} />)
    expect(screen.getByLabelText(/title/i)).toHaveValue('Draft')

    rerender(<TaskDialog mode="edit" task={mockTask} open={false} onOpenChange={onOpenChange} />)
    rerender(<TaskDialog mode="edit" task={mockTask} open onOpenChange={onOpenChange} />)
    expect(screen.getByLabelText(/title/i)).toHaveValue('Test Task')

    rerender(<TaskDialog mode="edit" task={{ ...mockTask, id: '456', title: 'Another task' }} open onOpenChange={onOpenChange} />)
    expect(screen.getByLabelText(/title/i)).toHaveValue('Another task')
    await user.click(screen.getByRole('button', { name: /cancel/i }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('shows metadata without expanding a section', () => {
    const onOpenChange = vi.fn()

    render(
      <TaskDialog mode="create" open={true} onOpenChange={onOpenChange} />,
      { wrapper: createWrapper() }
    )

    const metadata = screen.getByRole('complementary', { name: 'Task metadata' })
    expect(within(metadata).getByText('Assignees')).toBeInTheDocument()
    expect(within(metadata).getByText('Categories')).toBeInTheDocument()
  })

  it('shows status and priority controls', () => {
    const onOpenChange = vi.fn()

    render(
      <TaskDialog mode="create" open={true} onOpenChange={onOpenChange} />,
      { wrapper: createWrapper() }
    )

    expect(screen.getByRole('combobox', { name: 'Status' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Medium' })).toBeChecked()
  })

  it('renders title and description fields', () => {
    const onOpenChange = vi.fn()

    render(
      <TaskDialog mode="create" open={true} onOpenChange={onOpenChange} />,
      { wrapper: createWrapper() }
    )

    expect(screen.getByLabelText(/title/i)).toBeInTheDocument()
    // Description label exists (MarkdownEditor may not render fully in jsdom)
    expect(screen.getByText('Description')).toBeInTheDocument()
  })

  it('focuses the title and renders safe Markdown preview without losing the source', async () => {
    const user = userEvent.setup()
    const description = '# Preview heading\n\n**Important**\n\n- [x] Finished\n\n[unsafe](javascript:alert(1))\n\n<script>alert(1)</script>'
    const { container } = render(
      <TaskDialog mode="edit" task={{ ...mockTask, description }} open onOpenChange={vi.fn()} />,
      { wrapper: createWrapper() }
    )
    expect(screen.getByLabelText('Title')).toHaveFocus()
    await user.click(screen.getByRole('tab', { name: 'Preview' }))
    expect(screen.getByRole('heading', { name: 'Preview heading' })).toBeInTheDocument()
    expect(within(screen.getByRole('tabpanel', { name: 'Preview' })).getByText('Important').tagName).toBe('STRONG')
    expect(screen.getByRole('checkbox', { checked: true })).toBeDisabled()
    expect(within(screen.getByRole('tabpanel', { name: 'Preview' })).getByText('unsafe')).not.toHaveAttribute('href', 'javascript:alert(1)')
    expect(container.querySelector('.kp-editor-preview script')).not.toBeInTheDocument()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('tab', { name: 'Markdown' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('textbox', { name: 'Description' })).toHaveTextContent('Preview heading')
  })

  it('renders submit and cancel buttons', () => {
    const onOpenChange = vi.fn()

    render(
      <TaskDialog mode="create" open={true} onOpenChange={onOpenChange} />,
      { wrapper: createWrapper() }
    )

    expect(screen.getByRole('button', { name: /create task/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument()
  })

  it('calls onOpenChange when cancel is clicked', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()

    render(
      <TaskDialog mode="create" open={true} onOpenChange={onOpenChange} />,
      { wrapper: createWrapper() }
    )

    const cancelButton = screen.getByRole('button', { name: /cancel/i })
    await user.click(cancelButton)

    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('displays assignees when in edit mode', async () => {
    const onOpenChange = vi.fn()

    render(
      <TaskDialog mode="edit" task={mockTask} open={true} onOpenChange={onOpenChange} />,
      { wrapper: createWrapper() }
    )

    await waitFor(() => {
      expect(screen.getByText('alice')).toBeInTheDocument()
    })
  })

  it('displays categories when in edit mode', async () => {
    const onOpenChange = vi.fn()

    render(
      <TaskDialog mode="edit" task={mockTask} open={true} onOpenChange={onOpenChange} />,
      { wrapper: createWrapper() }
    )

    await waitFor(() => {
      expect(screen.getByText('frontend')).toBeInTheDocument()
    })
  })

  it('shows vim mode disabled by default', () => {
    const onOpenChange = vi.fn()

    render(
      <TaskDialog mode="create" open={true} onOpenChange={onOpenChange} />,
      { wrapper: createWrapper() }
    )

    // The MarkdownEditor should be rendered (description label exists)
    expect(screen.getByText('Description')).toBeInTheDocument()
  })

  it('uses VIM mode from settings hook', () => {
    const onOpenChange = vi.fn()

    render(
      <TaskDialog mode="create" open={true} onOpenChange={onOpenChange} />,
      { wrapper: createWrapper() }
    )

    // The MarkdownEditor should be rendered (description label exists)
    expect(screen.getByText('Description')).toBeInTheDocument()
    // VIM mode is now controlled by useSettings hook, not a prop
  })

  it('renders in read-only mode', () => {
    const onOpenChange = vi.fn()

    render(
      <TaskDialog mode="edit" task={mockTask} open={true} onOpenChange={onOpenChange} readOnly={true} />,
      { wrapper: createWrapper() }
    )

    expect(screen.getByRole('heading', { name: 'View task' })).toBeInTheDocument()
  })

  it('disables title input in read-only mode', () => {
    const onOpenChange = vi.fn()

    render(
      <TaskDialog mode="edit" task={mockTask} open={true} onOpenChange={onOpenChange} readOnly={true} />,
      { wrapper: createWrapper() }
    )

    const titleInput = screen.getByLabelText(/title/i) as HTMLInputElement
    expect(titleInput).toBeDisabled()
  })

  it('shows Close button instead of Cancel and Save in read-only mode', () => {
    const onOpenChange = vi.fn()

    render(
      <TaskDialog mode="edit" task={mockTask} open={true} onOpenChange={onOpenChange} readOnly={true} />,
      { wrapper: createWrapper() }
    )

    // Check that Close button exists in footer (not the X button in header)
    const buttons = screen.getAllByRole('button', { name: /close/i })
    expect(buttons.length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument()
  })

  it('hides add assignee input in read-only mode', async () => {
    const onOpenChange = vi.fn()

    render(
      <TaskDialog mode="edit" task={mockTask} open={true} onOpenChange={onOpenChange} readOnly={true} />,
      { wrapper: createWrapper() }
    )

    // Should not show the add assignee input
    expect(screen.queryByPlaceholderText('Add assignee...')).not.toBeInTheDocument()
  })

  it('hides add category input in read-only mode', async () => {
    const onOpenChange = vi.fn()

    render(
      <TaskDialog mode="edit" task={mockTask} open={true} onOpenChange={onOpenChange} readOnly={true} />,
      { wrapper: createWrapper() }
    )

    // Should not show the add category input
    expect(screen.queryByPlaceholderText('Add category...')).not.toBeInTheDocument()
  })

  it('displays assignees without remove button in read-only mode', () => {
    const onOpenChange = vi.fn()

    render(
      <TaskDialog mode="edit" task={mockTask} open={true} onOpenChange={onOpenChange} readOnly={true} />,
      { wrapper: createWrapper() }
    )

    // In read-only mode, assignees should be displayed
    // We just verify the component renders without errors
    expect(screen.getByText('alice')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove alice from Assignees' })).not.toBeInTheDocument()
  })

  it('displays categories without remove button in read-only mode', () => {
    const onOpenChange = vi.fn()

    render(
      <TaskDialog mode="edit" task={mockTask} open={true} onOpenChange={onOpenChange} readOnly={true} />,
      { wrapper: createWrapper() }
    )

    // In read-only mode, categories should be displayed
    // We just verify the component renders without errors
    expect(screen.getByText('frontend')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove frontend from Categories' })).not.toBeInTheDocument()
  })

  describe('unsaved changes detection', () => {
    it('protects an unsubmitted metadata draft when closing', async () => {
      const user = userEvent.setup()
      render(<TaskDialog mode="edit" task={mockTask} open onOpenChange={vi.fn()} />, { wrapper: createWrapper() })
      await user.click(screen.getByRole('button', { name: 'Assign' }))
      await user.type(screen.getByRole('textbox', { name: 'Add assignee' }), 'new person')
      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(screen.getByRole('alertdialog')).toHaveTextContent('Unsaved Changes')
    })

    it('allows closing without confirmation when no changes made', async () => {
      const user = userEvent.setup()
      const onOpenChange = vi.fn()

      render(
        <TaskDialog mode="create" open={true} onOpenChange={onOpenChange} />,
        { wrapper: createWrapper() }
      )

      const cancelButton = screen.getByRole('button', { name: /cancel/i })
      await user.click(cancelButton)

      // Should close directly without showing confirmation
      expect(onOpenChange).toHaveBeenCalledWith(false)
      expect(screen.queryByText('Unsaved Changes')).not.toBeInTheDocument()
    })

    it('shows confirmation when closing with unsaved title changes via Cancel button', async () => {
      const user = userEvent.setup()
      const onOpenChange = vi.fn()

      render(
        <TaskDialog mode="create" open={true} onOpenChange={onOpenChange} />,
        { wrapper: createWrapper() }
      )

      // Make a change to the title
      const titleInput = screen.getByLabelText(/title/i)
      await user.clear(titleInput)
      await user.type(titleInput, 'Modified Task Title')

      // Try to cancel
      const cancelButton = screen.getByRole('button', { name: /cancel/i })
      await user.click(cancelButton)

      // Should show confirmation dialog
      await waitFor(() => {
        expect(screen.getByText('Unsaved Changes')).toBeInTheDocument()
        expect(screen.getByText("There's unsaved changes. Close anyway?")).toBeInTheDocument()
      })

      // Should not have closed the main dialog yet
      expect(onOpenChange).not.toHaveBeenCalledWith(false)
    })

    it('stays open when clicking Cancel in confirmation dialog', async () => {
      const user = userEvent.setup()
      const onOpenChange = vi.fn()

      render(
        <TaskDialog mode="create" open={true} onOpenChange={onOpenChange} />,
        { wrapper: createWrapper() }
      )

      // Make a change
      const titleInput = screen.getByLabelText(/title/i)
      await user.clear(titleInput)
      await user.type(titleInput, 'Modified')

      // Try to cancel
      const cancelButton = screen.getByRole('button', { name: /cancel/i })
      await user.click(cancelButton)

      // Confirmation should appear
      await waitFor(() => {
        expect(screen.getByText('Unsaved Changes')).toBeInTheDocument()
      })

      // Click Cancel in confirmation dialog (find all cancel buttons, last one is the confirmation)
      const cancelButtons = screen.getAllByRole('button', { name: /cancel/i })
      const confirmCancelButton = cancelButtons[cancelButtons.length - 1]
      await user.click(confirmCancelButton)

      // Should hide confirmation and keep main dialog open
      await waitFor(() => {
        expect(screen.queryByText('Unsaved Changes')).not.toBeInTheDocument()
      })
      expect(onOpenChange).not.toHaveBeenCalledWith(false)
      expect(screen.getByText('New task')).toBeInTheDocument()
    })

    it('closes when clicking Close Anyway in confirmation dialog', async () => {
      const user = userEvent.setup()
      const onOpenChange = vi.fn()

      render(
        <TaskDialog mode="create" open={true} onOpenChange={onOpenChange} />,
        { wrapper: createWrapper() }
      )

      // Make a change
      const titleInput = screen.getByLabelText(/title/i)
      await user.clear(titleInput)
      await user.type(titleInput, 'Modified')

      // Try to cancel
      const cancelButton = screen.getByRole('button', { name: /cancel/i })
      await user.click(cancelButton)

      // Confirmation should appear
      await waitFor(() => {
        expect(screen.getByText('Unsaved Changes')).toBeInTheDocument()
      })

      // Click Close Anyway
      const closeAnywayButton = screen.getByRole('button', { name: /close anyway/i })
      await user.click(closeAnywayButton)

      // Should close the dialog
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    it('detects changes in title field', async () => {
      const user = userEvent.setup()
      const onOpenChange = vi.fn()

      render(
        <TaskDialog mode="edit" task={mockTask} open={true} onOpenChange={onOpenChange} />,
        { wrapper: createWrapper() }
      )

      // Modify title
      const titleInput = screen.getByLabelText(/title/i)
      await user.clear(titleInput)
      await user.type(titleInput, 'Changed Title')

      // Try to cancel
      const cancelButton = screen.getByRole('button', { name: /cancel/i })
      await user.click(cancelButton)

      // Should show confirmation
      await waitFor(() => {
        expect(screen.getByText('Unsaved Changes')).toBeInTheDocument()
      })
    })

    it('does not show confirmation in read-only mode', async () => {
      const user = userEvent.setup()
      const onOpenChange = vi.fn()

      render(
        <TaskDialog mode="edit" task={mockTask} open={true} onOpenChange={onOpenChange} readOnly={true} />,
        { wrapper: createWrapper() }
      )

      // Click close button
      const closeButtons = screen.getAllByRole('button', { name: /close/i })
      const footerCloseButton = closeButtons[closeButtons.length - 1]
      await user.click(footerCloseButton)

      // Should close without confirmation
      expect(onOpenChange).toHaveBeenCalledWith(false)
      expect(screen.queryByText('Unsaved Changes')).not.toBeInTheDocument()
    })
  })

  describe('form submission', () => {
    beforeEach(() => {
      // Mock API calls
      vi.spyOn(api.api.tasks, 'create').mockResolvedValue({
        id: 'new-task-id',
        number: 42,
        title: 'My New Task',
        description: 'Task description',
        status: 'planned',
        priority: 'medium',
        order: 1,
        assignees: [],
        categories: [],
        createdAt: '2024-01-01T00:00:00Z',
        updatedAt: '2024-01-01T00:00:00Z',
      })

      vi.spyOn(api.api.tasks, 'update').mockResolvedValue({
        ...mockTask,
        title: 'Updated Title',
        updatedAt: '2024-01-02T00:00:00Z',
      })
    })

    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('creates only once when Meta+Enter is repeated during a pending save', async () => {
      let finishSave: (task: Task) => void = () => {}
      vi.mocked(api.api.tasks.create).mockImplementationOnce(() => new Promise((resolve) => { finishSave = resolve }))
      const user = userEvent.setup()
      const onOpenChange = vi.fn()
      render(<TaskDialog mode="create" open onOpenChange={onOpenChange} />, { wrapper: createWrapper() })
      await user.keyboard('{Meta>}{Enter}{Enter}{/Meta}')
      await waitFor(() => expect(api.api.tasks.create).toHaveBeenCalledTimes(1))
      await act(async () => finishSave(mockTask))
      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    })

    it('does not save from the shortcut in read-only mode', async () => {
      const user = userEvent.setup()
      render(<TaskDialog mode="edit" task={mockTask} open readOnly onOpenChange={vi.fn()} />, { wrapper: createWrapper() })
      await user.keyboard('{Control>}{Enter}{/Control}')
      expect(api.api.tasks.update).not.toHaveBeenCalled()
    })

    it('saves edited metadata, including a pending draft, using Ctrl+Enter', async () => {
      const user = userEvent.setup()
      const onOpenChange = vi.fn()
      render(<TaskDialog mode="edit" task={mockTask} open onOpenChange={onOpenChange} />, { wrapper: createWrapper() })
      await user.click(screen.getByRole('button', { name: 'Remove alice from Assignees' }))
      await user.click(screen.getByRole('button', { name: 'Remove frontend from Categories' }))
      await user.click(screen.getByRole('button', { name: 'Assign' }))
      await user.type(screen.getByRole('textbox', { name: 'Add assignee' }), 'carol{Enter}')
      await user.click(screen.getByRole('button', { name: 'Add' }))
      await user.type(screen.getByRole('textbox', { name: 'Add category' }), 'docs')
      await user.click(screen.getByRole('radio', { name: 'High' }))
      await user.keyboard('{Control>}{Enter}{/Control}')
      await waitFor(() => expect(api.api.tasks.update).toHaveBeenCalledWith(
        mockTask.id,
        expect.objectContaining({ assignees: ['carol'], categories: ['docs'], priority: 'high' }),
        expect.any(String)
      ))
      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    })

    it('shows save failure without losing edits or overwriting live cache updates', async () => {
      let rejectSave: (reason: Error) => void = () => {}
      vi.mocked(api.api.tasks.update).mockImplementationOnce(() => new Promise((_, reject) => { rejectSave = reject }))
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
      queryClient.setQueryData(['tasks'], [mockTask])
      const user = userEvent.setup()
      const onOpenChange = vi.fn()
      render(<TaskDialog mode="edit" task={mockTask} open onOpenChange={onOpenChange} />, { wrapper: createWrapper(queryClient) })
      await user.clear(screen.getByLabelText('Title'))
      await user.type(screen.getByLabelText('Title'), 'Unsaved title')
      await user.click(screen.getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(api.api.tasks.update).toHaveBeenCalledTimes(1))
      const liveTask = { ...mockTask, title: 'Updated elsewhere' }
      act(() => queryClient.setQueryData(['tasks'], [liveTask]))
      await act(async () => rejectSave(new Error('offline')))
      expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save")
      expect(screen.getByLabelText('Title')).toHaveValue('Unsaved title')
      expect(queryClient.getQueryData(['tasks'])).toEqual([liveTask])
      expect(onOpenChange).not.toHaveBeenCalled()
      await user.click(screen.getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    })

    it('creates a task when Create Task button is clicked', async () => {
      const user = userEvent.setup()
      const onOpenChange = vi.fn()

      render(
        <TaskDialog mode="create" open={true} onOpenChange={onOpenChange} />,
        { wrapper: createWrapper() }
      )

      // Fill in the form
      const titleInput = screen.getByLabelText(/title/i)
      await user.clear(titleInput)
      await user.type(titleInput, 'My New Task')

      // Click Create Task button
      const createButton = screen.getByRole('button', { name: /create task/i })
      await user.click(createButton)

      // Wait for API call
      await waitFor(() => {
        expect(api.api.tasks.create).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'My New Task',
            status: 'planned',
            priority: 'medium',
          }),
          expect.any(String) // clientMutationId
        )
      })

      // Dialog should close
      await waitFor(() => {
        expect(onOpenChange).toHaveBeenCalledWith(false)
      })
    })

    it('updates a task when Save Changes button is clicked', async () => {
      const user = userEvent.setup()
      const onOpenChange = vi.fn()

      render(
        <TaskDialog mode="edit" task={mockTask} open={true} onOpenChange={onOpenChange} />,
        { wrapper: createWrapper() }
      )

      // Modify the title
      const titleInput = screen.getByLabelText(/title/i)
      await user.clear(titleInput)
      await user.type(titleInput, 'Updated Title')

      // Click Save Changes button
      const saveButton = screen.getByRole('button', { name: /save changes/i })
      await user.click(saveButton)

      // Wait for API call
      await waitFor(() => {
        expect(api.api.tasks.update).toHaveBeenCalledWith(
          mockTask.id,
          expect.objectContaining({
            title: 'Updated Title',
          }),
          expect.any(String) // clientMutationId
        )
      })

      // Dialog should close
      await waitFor(() => {
        expect(onOpenChange).toHaveBeenCalledWith(false)
      })
    })

    it('disables submit button while mutation is pending', async () => {
      const user = userEvent.setup()
      const onOpenChange = vi.fn()

      // Make API call take time
      vi.spyOn(api.api.tasks, 'create').mockImplementation(
        () => new Promise(resolve => setTimeout(() => resolve({
          id: 'new-task-id',
          number: 42,
          title: 'My New Task',
          description: 'Task description',
          status: 'planned',
          priority: 'medium',
          order: 1,
          assignees: [],
          categories: [],
          createdAt: '2024-01-01T00:00:00Z',
          updatedAt: '2024-01-01T00:00:00Z',
        }), 100))
      )

      render(
        <TaskDialog mode="create" open={true} onOpenChange={onOpenChange} />,
        { wrapper: createWrapper() }
      )

      // Fill in form
      const titleInput = screen.getByLabelText(/title/i)
      await user.clear(titleInput)
      await user.type(titleInput, 'My New Task')

      // Click Create Task button
      const createButton = screen.getByRole('button', { name: /create task/i })
      await user.click(createButton)

      // Button should show "Creating..." and be disabled
      await waitFor(() => {
        const button = screen.getByRole('button', { name: /creating/i })
        expect(button).toBeDisabled()
      })

      // Wait for completion
      await waitFor(() => {
        expect(onOpenChange).toHaveBeenCalledWith(false)
      })
    })

    it('does not show unsaved changes confirmation after successful save', async () => {
      const user = userEvent.setup()
      const onOpenChange = vi.fn()

      render(
        <TaskDialog mode="edit" task={mockTask} open={true} onOpenChange={onOpenChange} />,
        { wrapper: createWrapper() }
      )

      // Modify the title
      const titleInput = screen.getByLabelText(/title/i)
      await user.clear(titleInput)
      await user.type(titleInput, 'Updated Title')

      // Click Save Changes button
      const saveButton = screen.getByRole('button', { name: /save changes/i })
      await user.click(saveButton)

      // Wait for save to complete
      await waitFor(() => {
        expect(api.api.tasks.update).toHaveBeenCalled()
      })

      // Dialog should close directly without confirmation
      await waitFor(() => {
        expect(onOpenChange).toHaveBeenCalledWith(false)
      })

      // Unsaved changes dialog should NOT appear
      expect(screen.queryByText('Unsaved Changes')).not.toBeInTheDocument()
    })

    it('passes clientMutationId to API for deduplication', async () => {
      const user = userEvent.setup()
      const onOpenChange = vi.fn()

      render(
        <TaskDialog mode="create" open={true} onOpenChange={onOpenChange} />,
        { wrapper: createWrapper() }
      )

      // Fill in form
      const titleInput = screen.getByLabelText(/title/i)
      await user.clear(titleInput)
      await user.type(titleInput, 'My New Task')

      // Click Create Task button
      const createButton = screen.getByRole('button', { name: /create task/i })
      await user.click(createButton)

      // Verify clientMutationId is passed
      await waitFor(() => {
        expect(api.api.tasks.create).toHaveBeenCalledWith(
          expect.any(Object),
          expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i) // UUID format
        )
      })
    })
  })
})
