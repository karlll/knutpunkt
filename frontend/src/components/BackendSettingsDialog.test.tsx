import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BackendSettingsDialog } from './BackendSettingsDialog'
import { api } from '@/lib/api'

vi.mock('@/lib/api', () => ({
  api: { settings: { get: vi.fn() } },
}))

describe('BackendSettingsDialog', () => {
  let queryClient: QueryClient

  beforeEach(() => {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    vi.clearAllMocks()
  })

  const renderDialog = () => render(
    <QueryClientProvider client={queryClient}>
      <BackendSettingsDialog open={true} onOpenChange={() => {}} />
    </QueryClientProvider>
  )

  it('groups server configuration and distinguishes effective and configured titles', async () => {
    vi.mocked(api.settings.get).mockResolvedValue({
      settings: [
        { key: 'title', value: 'Runtime title', description: 'Effective title' },
        { key: 'title.default', value: 'Knutpunkt', description: 'Configured title' },
        { key: 'server.port', value: '8085', description: 'Port' },
        { key: 'server.host', value: '0.0.0.0', description: 'Host' },
        { key: 'tasks.directory', value: '/tmp/tasks', description: 'Tasks' },
        { key: 'terminal.enabled', value: 'false', description: 'Terminal' },
        { key: 'terminal.outputBufferSize', value: '10000', description: 'Output' },
        { key: 'terminal.idleTimeoutMinutes', value: '30', description: 'Idle' },
        { key: 'sse.keepaliveIntervalSeconds', value: '15', description: 'SSE' },
        { key: 'project.path', value: '/tmp/project', description: 'Project' },
      ],
    })
    renderDialog()

    expect(await screen.findByText('Runtime title')).toBeInTheDocument()
    expect(screen.getByText('Knutpunkt')).toBeInTheDocument()
    expect(screen.getByText('Reachable from your network')).toBeInTheDocument()
    expect(screen.getByText('/tmp/tasks')).toBeInTheDocument()
    expect(screen.getByText('terminal.outputBufferSize')).toBeInTheDocument()
    expect(screen.getByText('sse.keepaliveIntervalSeconds')).toBeInTheDocument()
  })

  it('keeps the end of a long path visible and exposes the full path', async () => {
    const path = '/Users/someone/Projects/a-rather-long-folder-name/docs/tasks'
    vi.mocked(api.settings.get).mockResolvedValue({
      settings: [{ key: 'tasks.directory', value: path, description: 'Tasks' }],
    })
    renderDialog()

    expect(await screen.findByText(path)).toHaveClass('sr-only')
    expect(screen.getByTitle(path)).toContainElement(screen.getByText(path.slice(-18)))
  })

  it('shows loading state', () => {
    vi.mocked(api.settings.get).mockImplementation(() => new Promise(() => {}))
    renderDialog()
    expect(screen.getByText('Loading settings...')).toBeInTheDocument()
  })

  it('shows an error and retries loading', async () => {
    vi.mocked(api.settings.get)
      .mockRejectedValueOnce(new Error('API Error'))
      .mockResolvedValueOnce({ settings: [{ key: 'title', value: 'Knutpunkt', description: 'Title' }] })
    renderDialog()

    expect(await screen.findByText("Couldn't load server settings")).toBeInTheDocument()
    screen.getByRole('button', { name: 'Try again' }).click()
    await waitFor(() => expect(api.settings.get).toHaveBeenCalledTimes(2))
  })
})
