import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@/test/test-utils'
import { SettingsDialog } from './SettingsDialog'
import * as useSettingsModule from '@/hooks/useSettings'
import { api } from '@/lib/api'
import { useThemeStore } from '@/stores/themeStore'

vi.mock('@/lib/api', () => ({
  api: {
    settings: {
      get: vi.fn(),
      update: vi.fn(),
    },
  },
}))

describe('SettingsDialog', () => {
  const mockUpdateSettings = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    const storage = new Map<string, string>()
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
        clear: () => storage.clear(),
      },
    })
    useThemeStore.setState({ theme: 'light' })
    vi.spyOn(useSettingsModule, 'useSettings').mockReturnValue([
      { vimMode: false, maxDoneTasksVisible: 5 },
      mockUpdateSettings,
    ])
    vi.mocked(api.settings.get).mockResolvedValue({
      settings: [
        { key: 'title', value: 'Knutpunkt', description: 'Application title' },
        { key: 'title.default', value: 'Knutpunkt', description: 'Configured startup title' },
      ],
    })
    vi.mocked(api.settings.update).mockResolvedValue({ message: 'Setting updated successfully' })
  })

  it('renders the immediate-settings view', () => {
    render(<SettingsDialog open={true} onOpenChange={vi.fn()} />)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('Changes save as you make them')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Server settings' })).toBeInTheDocument()
  })

  it('saves appearance immediately', () => {
    render(<SettingsDialog open={true} onOpenChange={vi.fn()} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(useThemeStore.getState().theme).toBe('dark')
  })

  it('saves Vim and valid Done limits immediately', () => {
    render(<SettingsDialog open={true} onOpenChange={vi.fn()} />)
    fireEvent.click(screen.getByRole('switch', { name: /Vim keybindings/i }))
    const done = screen.getByLabelText('Done cards shown')
    fireEvent.change(done, { target: { value: '15' } })

    expect(mockUpdateSettings).toHaveBeenCalledWith({ vimMode: true })
    expect(mockUpdateSettings).toHaveBeenCalledWith({ maxDoneTasksVisible: 15 })
  })

  it('shows an accessible error and does not persist invalid Done limits', () => {
    render(<SettingsDialog open={true} onOpenChange={vi.fn()} />)
    const done = screen.getByLabelText('Done cards shown')
    fireEvent.change(done, { target: { value: '80' } })

    expect(done).toHaveValue('80')
    expect(done).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent('Pick a number from 1 to 50.')
    expect(mockUpdateSettings).not.toHaveBeenCalledWith({ maxDoneTasksVisible: 80 })
  })

  it('saves title on blur', async () => {
    render(<SettingsDialog open={true} onOpenChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByLabelText('Board title')).toHaveValue('Knutpunkt'))
    const title = screen.getByLabelText('Board title')
    fireEvent.change(title, { target: { value: 'My Board' } })
    fireEvent.blur(title)

    await waitFor(() => expect(api.settings.update).toHaveBeenCalledWith('title', 'My Board'))
  })

  it('shows a recoverable title-save failure', async () => {
    vi.mocked(api.settings.update).mockRejectedValue(new Error('failed'))
    render(<SettingsDialog open={true} onOpenChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByLabelText('Board title')).toHaveValue('Knutpunkt'))
    const title = screen.getByLabelText('Board title')
    fireEvent.change(title, { target: { value: 'My Board' } })
    fireEvent.blur(title)

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save the board title")
  })
})
