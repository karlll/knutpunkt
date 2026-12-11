import { afterEach, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { api } from '@/lib/api'
import { useTerminalStore } from '@/stores/terminalStore'
import { useWorkflowPaneStore } from '@/stores/workflowPaneStore'

vi.mock('@/components/kanban/KanbanBoard', () => ({
  KanbanBoard: ({ createDialogOpen, filter }: { createDialogOpen: boolean; filter: string }) => (
    <div>{createDialogOpen ? 'Create task dialog' : 'Board content'}<span data-testid="board-filter">{filter}</span></div>
  ),
}))
vi.mock('@/components/terminal/Terminal', () => ({
  Terminal: () => <div>Terminal content</div>,
}))
vi.mock('@/components/terminal/TerminalDialog', () => ({
  TerminalDialog: ({ open }: { open: boolean }) => open ? <div>Terminal dialog</div> : null,
}))

afterEach(() => {
  vi.restoreAllMocks()
  useTerminalStore.setState({ pinnedSessions: new Set() })
})

it('keeps pinned terminal navigation while opening workflows and new tasks on the board', async () => {
  vi.spyOn(api.settings, 'get').mockResolvedValue({
    settings: [
      { key: 'title', value: 'Project', description: '' },
      { key: 'project.path', value: '/projects/project', description: '' },
      { key: 'terminal.enabled', value: 'true', description: '' },
    ],
  })
  vi.spyOn(api.terminal, 'listSessions').mockResolvedValue([{
    id: 'terminal-1',
    name: 'Shell',
    createdAt: '2024-01-01T00:00:00Z',
    lastActivity: '2024-01-01T00:00:00Z',
    workingDirectory: '/projects/project',
  }])
  useTerminalStore.setState({ pinnedSessions: new Set(['terminal-1']) })
  useWorkflowPaneStore.setState({ isExpanded: false })
  const user = userEvent.setup()
  const { unmount } = render(<App />)

  expect(await screen.findByRole('heading', { name: 'Project' })).toBeInTheDocument()
  expect(screen.getByLabelText('/projects/project')).toHaveAttribute('title', '/projects/project')
  await user.type(screen.getByRole('textbox', { name: 'Filter tasks' }), 'docs')
  expect(screen.getByTestId('board-filter')).toHaveTextContent('docs')
  await user.clear(screen.getByRole('textbox', { name: 'Filter tasks' }))
  expect(screen.getByTestId('board-filter')).toBeEmptyDOMElement()
  await user.click(await screen.findByRole('tab', { name: /Shell/ }))
  await user.click(screen.getByRole('button', { name: 'Workflows' }))
  expect(useWorkflowPaneStore.getState().isExpanded).toBe(true)
  expect(screen.getByRole('tab', { name: /Kanban Board/ })).toHaveAttribute('aria-selected', 'true')

  await user.click(screen.getByRole('tab', { name: /Shell/ }))
  await user.click(screen.getByRole('button', { name: 'New task' }))
  expect(screen.getByText('Create task dialog')).toBeVisible()
  expect(screen.getByRole('tab', { name: /Kanban Board/ })).toHaveAttribute('aria-selected', 'true')

  await user.click(screen.getByRole('button', { name: 'Open Terminal' }))
  expect(screen.getByText('Terminal dialog')).toBeVisible()
  unmount()
})
