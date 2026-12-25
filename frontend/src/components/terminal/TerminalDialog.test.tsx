import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { TerminalDialog } from './TerminalDialog'

// Mock the API
interface MockSession {
  id: string
  name: string
  workingDirectory: string
  lastActivity: string
  taskId?: string
}

const { mockListSessions } = vi.hoisted(() => ({
  mockListSessions: vi.fn<() => Promise<MockSession[]>>(() => Promise.resolve([])),
}))

vi.mock('@/lib/api', () => ({
  api: {
    terminal: {
      listSessions: mockListSessions,
    },
  },
}))

// Lets tests report the session ID the server would send, and count connections
const terminalMock = vi.hoisted(() => ({
  onSession: undefined as ((sessionId: string) => void) | undefined,
  connections: [] as (string | undefined)[],
}))

// Mock the Terminal component
vi.mock('./Terminal', () => ({
  Terminal: ({
    taskId,
    sessionId,
    onSession,
    onClose,
  }: {
    taskId?: string
    sessionId?: string
    onSession?: (sessionId: string) => void
    onClose?: () => void
  }) => {
    // Like the real component, connect on mount and again when these props change
    useEffect(() => {
      terminalMock.connections.push(sessionId)
      terminalMock.onSession = onSession
    }, [sessionId, onSession, taskId])
    return (
      <div data-testid="terminal-component" data-task-id={taskId} data-session-id={sessionId}>
        Terminal Component
        {onClose && (
          <button onClick={onClose} data-testid="terminal-close">
            Close from Terminal
          </button>
        )}
      </div>
    )
  },
}))

// Mock the terminal store
const mockIsPinned = vi.fn<(id: string) => boolean>(() => false)
const mockTogglePin = vi.fn()
const mockUnpinSession = vi.fn()

vi.mock('@/stores/terminalStore', () => ({
  useTerminalStore: () => ({
    isPinned: mockIsPinned,
    togglePin: mockTogglePin,
    unpinSession: mockUnpinSession,
    pinnedSessions: new Set(),
  }),
}))

// Helper to render with QueryClient
function renderWithQueryClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  })
  return { queryClient, ...render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>) }
}


describe('TerminalDialog', () => {
  const mockOnOpenChange = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    // Reset to empty sessions by default
    mockListSessions.mockResolvedValue([])
    terminalMock.onSession = undefined
    terminalMock.connections = []
  })

  describe('rendering', () => {
    it('returns focus to the opener after closing', async () => {
      function Example() {
        const [open, setOpen] = useState(false)
        return (
          <>
            <button onClick={() => setOpen(true)}>Open terminal</button>
            <TerminalDialog open={open} onOpenChange={setOpen} />
          </>
        )
      }
      const user = userEvent.setup()
      renderWithQueryClient(<Example />)
      const opener = screen.getByRole('button', { name: 'Open terminal' })
      await user.click(opener)
      await screen.findByRole('dialog')
      await user.keyboard('{Escape}')
      await waitFor(() => expect(opener).toHaveFocus())
    })

    it('renders dialog when open is true', async () => {
      renderWithQueryClient(<TerminalDialog open={true} onOpenChange={mockOnOpenChange} />)

      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(screen.getByText('Terminal')).toBeInTheDocument()
    })

    it('does not render terminal when open is false', () => {
      renderWithQueryClient(<TerminalDialog open={false} onOpenChange={mockOnOpenChange} />)

      expect(screen.queryByTestId('terminal-component')).not.toBeInTheDocument()
    })

    it('shows empty state when no sessions exist', async () => {
      renderWithQueryClient(<TerminalDialog open={true} onOpenChange={mockOnOpenChange} />)

      await waitFor(() => {
        expect(screen.getByText('No active sessions')).toBeInTheDocument()
      })
      expect(screen.getByText(/You don't have any active terminal sessions/i)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Create Session' })).toBeInTheDocument()
    })

    it('shows a retryable error instead of an empty state when loading fails', async () => {
      mockListSessions.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([])
      const user = userEvent.setup()
      renderWithQueryClient(<TerminalDialog open={true} onOpenChange={mockOnOpenChange} />)

      expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load terminal sessions.")
      expect(screen.queryByText('No active sessions')).not.toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Try again' }))
      expect(await screen.findByText('No active sessions')).toBeInTheDocument()
    })

    it('passes taskId to Terminal component when creating new session', async () => {
      renderWithQueryClient(<TerminalDialog open={true} onOpenChange={mockOnOpenChange} taskId="test-task-123" />)

      const user = userEvent.setup()

      // Click "Create Session" button in empty state
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Create Session' })).toBeInTheDocument()
      })
      await user.click(screen.getByRole('button', { name: 'Create Session' }))

      // Terminal should be shown with taskId
      await waitFor(() => {
        const terminal = screen.getByTestId('terminal-component')
        expect(terminal).toHaveAttribute('data-task-id', 'test-task-123')
      })
    })
  })

  describe('close button', () => {
    it('renders close button', async () => {
      renderWithQueryClient(<TerminalDialog open={true} onOpenChange={mockOnOpenChange} />)

      await waitFor(() => {
        const buttons = screen.getAllByRole('button', { name: /close/i })
        const footerCloseButton = buttons.find((btn) => btn.textContent === 'Close')
        expect(footerCloseButton).toBeInTheDocument()
      })
    })

    it('calls onOpenChange with false when close button is clicked', async () => {
      const user = userEvent.setup()
      renderWithQueryClient(<TerminalDialog open={true} onOpenChange={mockOnOpenChange} />)

      // Wait for dialog to render
      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument()
      })

      // Get all buttons with "Close" and find the one in the footer (has variant="outline")
      const buttons = screen.getAllByRole('button', { name: /close/i })
      const footerCloseButton = buttons.find((btn) => btn.textContent === 'Close')

      await user.click(footerCloseButton!)

      expect(mockOnOpenChange).toHaveBeenCalledWith(false)
    })
  })

  describe('terminal lifecycle', () => {
    it('passes onClose callback to Terminal component', async () => {
      renderWithQueryClient(<TerminalDialog open={true} onOpenChange={mockOnOpenChange} />)

      const user = userEvent.setup()

      // Click "Create Session" to show terminal
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Create Session' })).toBeInTheDocument()
      })
      await user.click(screen.getByRole('button', { name: 'Create Session' }))

      await waitFor(() => {
        const terminalCloseButton = screen.getByTestId('terminal-close')
        expect(terminalCloseButton).toBeInTheDocument()
      })
    })

    it('closes dialog when Terminal triggers onClose', async () => {
      const user = userEvent.setup()
      renderWithQueryClient(<TerminalDialog open={true} onOpenChange={mockOnOpenChange} />)

      // Click "Create Session" to show terminal
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Create Session' })).toBeInTheDocument()
      })
      await user.click(screen.getByRole('button', { name: 'Create Session' }))

      await waitFor(() => {
        expect(screen.getByTestId('terminal-close')).toBeInTheDocument()
      })

      const terminalCloseButton = screen.getByTestId('terminal-close')
      await user.click(terminalCloseButton)

      expect(mockOnOpenChange).toHaveBeenCalledWith(false)
    })

    it('remounts Terminal component on subsequent opens', async () => {
      const queryClient = new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
          },
        },
      })
      const { rerender } = render(
        <QueryClientProvider client={queryClient}>
          <TerminalDialog open={true} onOpenChange={mockOnOpenChange} />
        </QueryClientProvider>
      )

      const user = userEvent.setup()

      // Click "Create Session" to show terminal
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Create Session' })).toBeInTheDocument()
      })
      await user.click(screen.getByRole('button', { name: 'Create Session' }))

      // Verify terminal is present after creating session
      await waitFor(() => {
        expect(screen.getByTestId('terminal-component')).toBeInTheDocument()
      })

      // Click the close button to close the dialog (this resets state)
      const buttons = screen.getAllByRole('button', { name: /close/i })
      const footerCloseButton = buttons.find((btn) => btn.textContent === 'Close')
      expect(footerCloseButton).toBeInTheDocument()
      await user.click(footerCloseButton!)

      // Verify onOpenChange was called
      expect(mockOnOpenChange).toHaveBeenCalledWith(false)

      // Simulate closing the dialog
      rerender(
        <QueryClientProvider client={queryClient}>
          <TerminalDialog open={false} onOpenChange={mockOnOpenChange} />
        </QueryClientProvider>
      )

      // Terminal should be removed when closed
      expect(screen.queryByTestId('terminal-component')).not.toBeInTheDocument()

      // Reopen dialog
      rerender(
        <QueryClientProvider client={queryClient}>
          <TerminalDialog open={true} onOpenChange={mockOnOpenChange} />
        </QueryClientProvider>
      )

      // Should show empty state again (since session creation is reset)
      await waitFor(() => {
        expect(screen.getByText('No active sessions')).toBeInTheDocument()
      })
    })
  })

  describe('creating a session', () => {
    const session = (id: string): MockSession => ({
      id,
      name: `Name of ${id}`,
      workingDirectory: '/home/user',
      lastActivity: new Date().toISOString(),
    })

    it.each([
      { existing: [], button: 'Create Session' },
      { existing: [session('old')], button: 'New Session' },
    ])('keeps the new terminal connected after a list refresh ($button)', async ({ existing, button }) => {
      const user = userEvent.setup()
      mockListSessions.mockResolvedValue(existing)
      const { queryClient } = renderWithQueryClient(
        <TerminalDialog open={true} onOpenChange={mockOnOpenChange} />
      )
      await user.click(await screen.findByRole('button', { name: button }))
      const terminal = screen.getByTestId('terminal-component')
      expect(screen.queryByRole('button', { name: 'Back to Sessions' })).not.toBeInTheDocument()

      // The list may refresh before the ID is known, and may include another client's session
      mockListSessions.mockResolvedValue([...existing, session('new'), session('other')])
      await act(() => queryClient.refetchQueries({ queryKey: ['terminalSessions'] }))
      expect(screen.getByTestId('terminal-component')).toBe(terminal)

      act(() => terminalMock.onSession?.('new'))
      await act(() => queryClient.refetchQueries({ queryKey: ['terminalSessions'] }))
      expect(screen.getByTestId('terminal-component')).toBe(terminal)
      expect(screen.queryByText('Creating session...')).not.toBeInTheDocument()
      expect(terminalMock.connections).toEqual([undefined])

      await user.click(screen.getByRole('button', { name: 'Back to Sessions' }))
      await user.click(screen.getByText('Name of new'))
      expect(terminalMock.connections).toEqual([undefined, 'new'])
    })

    it('does not start another session when the list becomes empty', async () => {
      const user = userEvent.setup()
      const { queryClient } = renderWithQueryClient(
        <TerminalDialog open={true} onOpenChange={mockOnOpenChange} />
      )
      await user.click(await screen.findByRole('button', { name: 'Create Session' }))
      mockListSessions.mockResolvedValue([session('new')])
      act(() => terminalMock.onSession?.('new'))
      await user.click(screen.getByRole('button', { name: 'Back to Sessions' }))
      await screen.findByText('Name of new')

      mockListSessions.mockResolvedValue([])
      await act(() => queryClient.refetchQueries({ queryKey: ['terminalSessions'] }))

      expect(await screen.findByText('No active sessions')).toBeInTheDocument()
      expect(terminalMock.connections).toEqual([undefined])
    })

    it('does not start another session when reopened after Escape', async () => {
      const user = userEvent.setup()
      function Example() {
        const [open, setOpen] = useState(false)
        return (
          <>
            <button onClick={() => setOpen(true)}>Open terminal</button>
            <TerminalDialog open={open} onOpenChange={setOpen} />
          </>
        )
      }
      renderWithQueryClient(<Example />)
      await user.click(screen.getByRole('button', { name: 'Open terminal' }))
      await user.click(await screen.findByRole('button', { name: 'Create Session' }))
      mockListSessions.mockResolvedValue([session('new')])
      act(() => terminalMock.onSession?.('new'))

      await user.keyboard('{Escape}')
      await user.click(await screen.findByRole('button', { name: 'Open terminal' }))

      expect(await screen.findByText('Name of new')).toBeInTheDocument()
      expect(terminalMock.connections).toEqual([undefined])
    })
  })

  describe('layout and structure', () => {
    it('has proper dialog structure with header, content, and footer', async () => {
      renderWithQueryClient(<TerminalDialog open={true} onOpenChange={mockOnOpenChange} />)

      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(screen.getByText('Terminal')).toBeInTheDocument()

      // Should show empty state when no sessions
      await waitFor(() => {
        expect(screen.getByText('No active sessions')).toBeInTheDocument()
      })

      // Verify footer close button exists
      const buttons = screen.getAllByRole('button', { name: /close/i })
      const footerCloseButton = buttons.find((btn) => btn.textContent === 'Close')
      expect(footerCloseButton).toBeInTheDocument()
    })

    it('applies correct CSS classes for layout', async () => {
      renderWithQueryClient(<TerminalDialog open={true} onOpenChange={mockOnOpenChange} />)

      await waitFor(() => {
        const dialog = screen.getByRole('dialog')
        expect(dialog).toHaveClass('flex', 'flex-col')
      })
    })
  })

  describe('pinned session behavior', () => {
    beforeEach(() => {
      // Mock sessions data for these tests
      mockListSessions.mockResolvedValue([
        {
          id: 'session1',
          name: 'Session 1',
          workingDirectory: '/home/user',
          lastActivity: new Date().toISOString(),
        },
        {
          id: 'session2',
          name: 'Session 2',
          workingDirectory: '/home/user/project',
          lastActivity: new Date().toISOString(),
        },
      ])
    })

    it('calls onSwitchToTab when clicking a pinned session', async () => {
      const user = userEvent.setup()
      const onSwitchToTab = vi.fn()

      // Mock isPinned to return true for session1
      mockIsPinned.mockImplementation((id) => id === 'session1')

      renderWithQueryClient(
        <TerminalDialog open={true} onOpenChange={mockOnOpenChange} onSwitchToTab={onSwitchToTab} />
      )

      await waitFor(() => {
        expect(screen.getByText('Active sessions')).toBeInTheDocument()
      })

      // Click on the pinned session - find the main session button (not the pin/unpin button)
      const sessionButtons = screen.getAllByRole('button')
      const session1Button = sessionButtons.find(btn =>
        btn.textContent?.includes('Session 1') &&
        btn.textContent?.includes('/home/user')
      )
      await user.click(session1Button!)

      // Should call onSwitchToTab with the session ID
      expect(onSwitchToTab).toHaveBeenCalledWith('session1')
    })

    it('does not call onSwitchToTab when clicking a non-pinned session', async () => {
      const user = userEvent.setup()
      const onSwitchToTab = vi.fn()

      // Mock isPinned to return false for all sessions
      mockIsPinned.mockReturnValue(false)

      renderWithQueryClient(
        <TerminalDialog open={true} onOpenChange={mockOnOpenChange} onSwitchToTab={onSwitchToTab} />
      )

      await waitFor(() => {
        expect(screen.getByText('Active sessions')).toBeInTheDocument()
      })

      // Click on the non-pinned session - find the main session button (not the pin/unpin button)
      const sessionButtons = screen.getAllByRole('button')
      const session1Button = sessionButtons.find(btn =>
        btn.textContent?.includes('Session 1') &&
        btn.textContent?.includes('/home/user')
      )
      await user.click(session1Button!)

      // Should not call onSwitchToTab
      expect(onSwitchToTab).not.toHaveBeenCalled()

      // Should show the terminal instead
      await waitFor(() => {
        expect(screen.getByText('Interactive terminal session with real-time command execution')).toBeInTheDocument()
      })
    })

    it('does not call onSwitchToTab when onSwitchToTab is not provided', async () => {
      const user = userEvent.setup()

      // Mock isPinned to return true for session1
      mockIsPinned.mockImplementation((id) => id === 'session1')

      renderWithQueryClient(
        <TerminalDialog open={true} onOpenChange={mockOnOpenChange} />
      )

      await waitFor(() => {
        expect(screen.getByText('Active sessions')).toBeInTheDocument()
      })

      // Click on the pinned session - find the main session button (not the pin/unpin button)
      const sessionButtons = screen.getAllByRole('button')
      const session1Button = sessionButtons.find(btn =>
        btn.textContent?.includes('Session 1') &&
        btn.textContent?.includes('/home/user')
      )
      await user.click(session1Button!)

      // Should show the terminal (fallback behavior)
      await waitFor(() => {
        expect(screen.getByText('Interactive terminal session with real-time command execution')).toBeInTheDocument()
      })
    })

    it('shows Pinned badge for pinned sessions', async () => {
      // Mock isPinned to return true for session1
      mockIsPinned.mockImplementation((id) => id === 'session1')

      renderWithQueryClient(<TerminalDialog open={true} onOpenChange={mockOnOpenChange} />)

      await waitFor(() => {
        expect(screen.getByText('Pinned')).toBeInTheDocument()
      })
    })
  })
})
