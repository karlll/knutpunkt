import { beforeEach, describe, expect, it, vi } from 'vitest'

const loadStore = async () => {
  vi.resetModules()
  return (await import('./workflowPaneStore')).useWorkflowPaneStore
}

describe('workflowPaneStore', () => {
  beforeEach(() => localStorage.clear())

  it('starts closed so the pane does not cover the board', async () => {
    const store = await loadStore()
    expect(store.getState().isExpanded).toBe(false)
  })

  it('remembers a pane that was left open', async () => {
    const store = await loadStore()
    store.getState().setExpanded(true)
    expect((await loadStore()).getState().isExpanded).toBe(true)
  })
})
