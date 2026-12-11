import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@/test/test-utils'
import { userEvent } from '@testing-library/user-event'
import { Header } from './Header'

describe('Header', () => {
  it('shows board identity and the full project path in a tooltip', () => {
    const path = '/Users/example/Projects/a-long-project-name'
    render(<Header title="My board" projectPath={path} />)

    expect(screen.getByRole('heading', { name: 'My board' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Knutpunkt Logo' })).toBeInTheDocument()
    expect(screen.getByLabelText(path)).toHaveAttribute('title', path)
    expect(screen.getByLabelText(path)).toHaveTextContent(path)
  })

  it('omits a missing path and optionally hides the logo', () => {
    render(<Header showLogo={false} />)
    expect(screen.queryByRole('img', { name: 'Knutpunkt Logo' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Knutpunkt' })).toBeInTheDocument()
  })

  it('focuses the filter with / without stealing shortcuts from editors or dialogs', async () => {
    const user = userEvent.setup()
    render(<><Header /><input aria-label="Other input" /><div contentEditable aria-label="Editor" /></>)
    const filter = screen.getByRole('textbox', { name: 'Filter tasks' })

    await user.keyboard('/')
    expect(filter).toHaveFocus()
    expect(filter).not.toHaveAttribute('readonly')

    const otherInput = screen.getByLabelText('Other input')
    await user.click(otherInput)
    await user.keyboard('/')
    expect(otherInput).toHaveFocus()
    expect(otherInput).toHaveValue('/')

    const editor = screen.getByLabelText('Editor')
    editor.focus()
    await user.keyboard('/')
    expect(editor).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Board settings' }))
    const dialog = await screen.findByRole('dialog')
    const key = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true })
    fireEvent(dialog, key)
    expect(key.defaultPrevented).toBe(false)
    expect(filter).not.toHaveFocus()
  })

  it('opens settings and invokes the provided navigation actions', async () => {
    const user = userEvent.setup()
    const onCreateTask = vi.fn()
    const onOpenWorkflow = vi.fn()
    const onOpenTerminal = vi.fn()
    render(
      <Header onCreateTask={onCreateTask} onOpenWorkflow={onOpenWorkflow}
        onOpenTerminal={onOpenTerminal} terminalEnabled />
    )

    await user.click(screen.getByRole('button', { name: 'New task' }))
    await user.click(screen.getByRole('button', { name: 'Workflows' }))
    await user.click(screen.getByRole('button', { name: 'Open Terminal' }))
    expect(onCreateTask).toHaveBeenCalledOnce()
    expect(onOpenWorkflow).toHaveBeenCalledOnce()
    expect(onOpenTerminal).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: /theme/i })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Board settings' }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
  })

  it('does not expose terminal access when it is disabled', () => {
    render(<Header onOpenTerminal={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Open Terminal' })).not.toBeInTheDocument()
  })
})
