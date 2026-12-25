import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@/test/test-utils'
import userEvent from '@testing-library/user-event'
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

function SettingsHarness() {
  const [open, setOpen] = useState(true)
  return (
    <>
      <button onClick={() => setOpen(true)}>Open settings</button>
      <SettingsDialog open={open} onOpenChange={setOpen} />
    </>
  )
}

describe('SettingsDialog', () => {
  const mockUpdateSettings = vi.fn()

  beforeEach(() => {
    vi.resetAllMocks()
    localStorage.clear()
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

  it('keeps the dialog and draft open when a save triggered by close fails, and retries', async () => {
    const user = userEvent.setup()
    vi.mocked(api.settings.update)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ message: 'saved' })
    render(<SettingsHarness />)
    const title = await screen.findByDisplayValue('Knutpunkt')
    await waitFor(() => expect(title).toBeEnabled())
    await user.clear(title)
    await user.type(title, 'My Board')
    await user.click(screen.getByRole('button', { name: 'Close' }))

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save the board title")
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByLabelText('Board title')).toHaveValue('My Board')
    expect(api.settings.update).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(api.settings.update).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('waits for a pending blur save before closing, without submitting twice', async () => {
    const user = userEvent.setup()
    let resolveSave!: (value: { message: string }) => void
    vi.mocked(api.settings.update).mockImplementation(() => new Promise((resolve) => {
      resolveSave = resolve
    }))
    render(<SettingsHarness />)
    const title = await screen.findByDisplayValue('Knutpunkt')
    await waitFor(() => expect(title).toBeEnabled())
    await user.clear(title)
    await user.type(title, 'My Board')
    await user.click(screen.getByRole('button', { name: 'Close' }))

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByLabelText('Board title')).toHaveValue('My Board')
    expect(screen.getByLabelText('Board title')).toHaveAttribute('readonly')
    expect(api.settings.update).toHaveBeenCalledTimes(1)
    await act(async () => resolveSave({ message: 'saved' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('preserves a failed draft if the parent closes the dialog while saving', async () => {
    let rejectSave!: (reason: Error) => void
    vi.mocked(api.settings.update).mockImplementation(() => new Promise((_resolve, reject) => {
      rejectSave = reject
    }))
    const { rerender } = render(<SettingsDialog open={true} onOpenChange={vi.fn()} />)
    const title = await screen.findByDisplayValue('Knutpunkt')
    await waitFor(() => expect(title).toBeEnabled())
    fireEvent.change(title, { target: { value: 'My Board' } })
    fireEvent.blur(title)
    await waitFor(() => expect(api.settings.update).toHaveBeenCalledTimes(1))
    rerender(<SettingsDialog open={false} onOpenChange={vi.fn()} />)
    await act(async () => rejectSave(new Error('offline')))
    rerender(<SettingsDialog open={true} onOpenChange={vi.fn()} />)

    expect(screen.getByLabelText('Board title')).toHaveValue('My Board')
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't save the board title")
    fireEvent.click(screen.getByRole('button', { name: 'Discard title change' }))
    expect(screen.getByLabelText('Board title')).toHaveValue('Knutpunkt')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('lets the user discard a blank title rather than closing with an invalid draft', async () => {
    const user = userEvent.setup()
    render(<SettingsHarness />)
    const title = await screen.findByDisplayValue('Knutpunkt')
    await waitFor(() => expect(title).toBeEnabled())
    await user.clear(title)
    await user.click(screen.getByRole('button', { name: 'Close' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Enter a board title.')
    expect(title).toHaveAttribute('aria-invalid', 'true')
    expect(api.settings.update).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Discard title change' }))
    expect(title).toHaveValue('Knutpunkt')
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
