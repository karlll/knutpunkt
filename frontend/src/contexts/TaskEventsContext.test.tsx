import React from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useTaskEvents } from './taskEvents'
import { TaskEventsProvider } from './TaskEventsContext'
import type { Task } from '@/lib/api'
import type { components } from '@/types/api'

type TaskEvent = components['schemas']['TaskEvent']

// Mock EventSource
class MockEventSource {
  url: string
  readyState: number = 1
  onopen: ((event: Event) => void) | null = null
  onerror: ((event: Event) => void) | null = null
  private listeners: Map<string, Set<EventListener>> = new Map()

  constructor(url: string) {
    this.url = url
  }

  addEventListener(type: string, listener: EventListener): void {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set())
    }
    this.listeners.get(type)!.add(listener)
  }

  removeEventListener(type: string, listener: EventListener): void {
    this.listeners.get(type)?.delete(listener)
  }

  close(): void {
    this.readyState = 2
  }

  dispatchEvent(event: Event): boolean {
    const listeners = this.listeners.get(event.type)
    if (listeners) {
      listeners.forEach(listener => listener(event))
    }
    return true
  }

  // Helper to simulate SSE message
  simulateMessage(type: string, data: unknown): void {
    const event = new MessageEvent(type, { data: JSON.stringify(data) })
    this.dispatchEvent(event)
  }
}

describe('TaskEventsProvider', () => {
  let queryClient: QueryClient
  let eventSourceInstance: MockEventSource | null = null

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    })

    // Mock EventSource constructor
    const registerInstance = (instance: MockEventSource) => { eventSourceInstance = instance }
    vi.stubGlobal('EventSource', class extends MockEventSource {
      constructor(url: string) {
        super(url)
        registerInstance(this)
      }
    })

    // Mock console.log to avoid noise
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    eventSourceInstance = null
    vi.restoreAllMocks()
  })

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <TaskEventsProvider>{children}</TaskEventsProvider>
    </QueryClientProvider>
  )

  it('connects to EventSource on mount', () => {
    renderHook(() => useTaskEvents(), { wrapper })

    expect(eventSourceInstance).not.toBeNull()
    expect(eventSourceInstance?.url).toContain('/events/tasks')
  })

  it('does not connect when disabled', () => {
    renderHook(() => useTaskEvents(), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={queryClient}>
          <TaskEventsProvider enabled={false}>{children}</TaskEventsProvider>
        </QueryClientProvider>
      ),
    })

    expect(eventSourceInstance).toBeNull()
  })

  it('disconnects on unmount', () => {
    const { unmount } = renderHook(() => useTaskEvents(), { wrapper })

    const closeSpy = vi.spyOn(eventSourceInstance!, 'close')

    unmount()

    expect(closeSpy).toHaveBeenCalled()
  })

  it('tracks mutations', () => {
    const { result } = renderHook(() => useTaskEvents(), { wrapper })

    const mutationId = 'test-mutation-id'
    result.current.trackMutation(mutationId)

    // Mutation should be tracked (tested indirectly via event skipping)
    expect(result.current).toBeDefined()
  })

  it('handles task.created events and updates cache', async () => {
    // Set initial cache state
    queryClient.setQueryData<Task[]>(['tasks'], [])

    renderHook(() => useTaskEvents(), { wrapper })

    const newTask: Task = {
      id: 'task-1',
      number: 1,
      title: 'New Task',
      description: 'Description',
      status: 'planned',
      priority: 'medium',
      order: 1,
      assignees: [],
      categories: [],
      createdAt: '2025-01-15T10:00:00Z',
      updatedAt: '2025-01-15T10:00:00Z',
    }

    const eventData: TaskEvent = {
      eventType: 'task.created',
      taskId: 'task-1',
      timestamp: '2025-01-15T10:00:00Z',
      clientMutationId: null,
      task: newTask,
    }

    // Simulate SSE event
    eventSourceInstance!.simulateMessage('task.created', eventData)

    await waitFor(() => {
      const tasks = queryClient.getQueryData<Task[]>(['tasks'])
      expect(tasks).toHaveLength(1)
      expect(tasks![0]).toEqual(newTask)
    })
  })

  it('handles task.updated events and updates cache', async () => {
    const existingTask: Task = {
      id: 'task-1',
      number: 1,
      title: 'Old Title',
      description: 'Old Description',
      status: 'planned',
      priority: 'medium',
      order: 1,
      assignees: [],
      categories: [],
      createdAt: '2025-01-15T10:00:00Z',
      updatedAt: '2025-01-15T10:00:00Z',
    }

    queryClient.setQueryData<Task[]>(['tasks'], [existingTask])

    renderHook(() => useTaskEvents(), { wrapper })

    const updatedTask: Task = {
      ...existingTask,
      title: 'New Title',
      updatedAt: '2025-01-15T11:00:00Z',
    }

    const eventData: TaskEvent = {
      eventType: 'task.updated',
      taskId: 'task-1',
      timestamp: '2025-01-15T11:00:00Z',
      clientMutationId: null,
      task: updatedTask,
    }

    eventSourceInstance!.simulateMessage('task.updated', eventData)

    await waitFor(() => {
      const tasks = queryClient.getQueryData<Task[]>(['tasks'])
      expect(tasks).toHaveLength(1)
      expect(tasks![0].title).toBe('New Title')
    })
  })

  it('handles task.deleted events and updates cache', async () => {
    const existingTask: Task = {
      id: 'task-1',
      number: 1,
      title: 'Task to Delete',
      description: 'Description',
      status: 'planned',
      priority: 'medium',
      order: 1,
      assignees: [],
      categories: [],
      createdAt: '2025-01-15T10:00:00Z',
      updatedAt: '2025-01-15T10:00:00Z',
    }

    queryClient.setQueryData<Task[]>(['tasks'], [existingTask])

    renderHook(() => useTaskEvents(), { wrapper })

    const eventData: TaskEvent = {
      eventType: 'task.deleted',
      taskId: 'task-1',
      timestamp: '2025-01-15T12:00:00Z',
      clientMutationId: null,
      task: existingTask,
    }

    eventSourceInstance!.simulateMessage('task.deleted', eventData)

    await waitFor(() => {
      const tasks = queryClient.getQueryData<Task[]>(['tasks'])
      expect(tasks).toHaveLength(0)
    })
  })

  it('skips task.created events with tracked clientMutationId', async () => {
    queryClient.setQueryData<Task[]>(['tasks'], [])

    const { result } = renderHook(() => useTaskEvents(), { wrapper })

    const mutationId = 'my-mutation-id'
    result.current.trackMutation(mutationId)

    const newTask: Task = {
      id: 'task-1',
      number: 1,
      title: 'New Task',
      description: 'Description',
      status: 'planned',
      priority: 'medium',
      order: 1,
      assignees: [],
      categories: [],
      createdAt: '2025-01-15T10:00:00Z',
      updatedAt: '2025-01-15T10:00:00Z',
    }

    const eventData: TaskEvent = {
      eventType: 'task.created',
      taskId: 'task-1',
      timestamp: '2025-01-15T10:00:00Z',
      clientMutationId: mutationId,
      task: newTask,
    }

    eventSourceInstance!.simulateMessage('task.created', eventData)

    // Wait a bit to ensure event is processed
    await new Promise(resolve => setTimeout(resolve, 100))

    // Cache should NOT be updated because we tracked this mutation
    const tasks = queryClient.getQueryData<Task[]>(['tasks'])
    expect(tasks).toHaveLength(0)
  })

  it('skips task.updated events with tracked clientMutationId', async () => {
    const existingTask: Task = {
      id: 'task-1',
      number: 1,
      title: 'Old Title',
      description: 'Description',
      status: 'planned',
      priority: 'medium',
      order: 1,
      assignees: [],
      categories: [],
      createdAt: '2025-01-15T10:00:00Z',
      updatedAt: '2025-01-15T10:00:00Z',
    }

    queryClient.setQueryData<Task[]>(['tasks'], [existingTask])

    const { result } = renderHook(() => useTaskEvents(), { wrapper })

    const mutationId = 'my-mutation-id'
    result.current.trackMutation(mutationId)

    const updatedTask: Task = {
      ...existingTask,
      title: 'New Title',
      updatedAt: '2025-01-15T11:00:00Z',
    }

    const eventData: TaskEvent = {
      eventType: 'task.updated',
      taskId: 'task-1',
      timestamp: '2025-01-15T11:00:00Z',
      clientMutationId: mutationId,
      task: updatedTask,
    }

    eventSourceInstance!.simulateMessage('task.updated', eventData)

    await new Promise(resolve => setTimeout(resolve, 100))

    // Title should NOT change because we tracked this mutation
    const tasks = queryClient.getQueryData<Task[]>(['tasks'])
    expect(tasks![0].title).toBe('Old Title')
  })

  it('prevents duplicate tasks in cache', async () => {
    const existingTask: Task = {
      id: 'task-1',
      number: 1,
      title: 'Existing Task',
      description: 'Description',
      status: 'planned',
      priority: 'medium',
      order: 1,
      assignees: [],
      categories: [],
      createdAt: '2025-01-15T10:00:00Z',
      updatedAt: '2025-01-15T10:00:00Z',
    }

    queryClient.setQueryData<Task[]>(['tasks'], [existingTask])

    renderHook(() => useTaskEvents(), { wrapper })

    const eventData: TaskEvent = {
      eventType: 'task.created',
      taskId: 'task-1',
      timestamp: '2025-01-15T10:00:00Z',
      clientMutationId: null,
      task: existingTask,
    }

    eventSourceInstance!.simulateMessage('task.created', eventData)

    await new Promise(resolve => setTimeout(resolve, 100))

    // Should still only have one task
    const tasks = queryClient.getQueryData<Task[]>(['tasks'])
    expect(tasks).toHaveLength(1)
  })

  it('logs connection events', async () => {
    const logSpy = vi.spyOn(console, 'log')

    renderHook(() => useTaskEvents(), { wrapper })

    // Simulate onopen
    if (eventSourceInstance!.onopen) {
      eventSourceInstance!.onopen(new Event('open'))
    }

    expect(logSpy).toHaveBeenCalledWith('[SSE] Connected to task events')
  })

  it('handles connection errors', async () => {
    const errorSpy = vi.spyOn(console, 'error')

    renderHook(() => useTaskEvents(), { wrapper })

    // Simulate error
    if (eventSourceInstance!.onerror) {
      eventSourceInstance!.onerror(new Event('error'))
    }

    expect(errorSpy).toHaveBeenCalledWith('[SSE] Connection error:', expect.any(Event))
  })

  describe('keeping the task list complete', () => {
    const doneTask = (number: number): Task => ({
      id: `task-${number}`,
      number,
      title: `Task ${number}`,
      description: '',
      status: 'done',
      priority: 'medium',
      order: number,
      assignees: [],
      categories: [],
      createdAt: '2025-01-15T10:00:00Z',
      updatedAt: '2025-01-15T10:00:00Z',
    })
    const created = (task: Task, clientMutationId: string | null = null): TaskEvent => ({
      eventType: 'task.created',
      taskId: task.id,
      timestamp: task.createdAt,
      clientMutationId,
      task,
    })

    // Each list request stays pending until the test resolves it with a snapshot.
    const renderTasks = () => {
      const requests: ((tasks: Task[]) => void)[] = []
      const { result } = renderHook(() => ({
        events: useTaskEvents(),
        tasks: useQuery({
          queryKey: ['tasks'],
          queryFn: () => new Promise<Task[]>((resolve) => { requests.push(resolve) }),
        }),
      }), { wrapper })
      const respond = async (index: number, tasks: Task[]) => {
        await waitFor(() => expect(requests.length).toBeGreaterThan(index))
        await act(async () => { requests[index](tasks) })
      }
      const numbers = () => queryClient.getQueryData<Task[]>(['tasks'])?.map((task) => task.number)
      return { result, requests, respond, numbers }
    }
    const send = (type: string, data: unknown) =>
      act(async () => { eventSourceInstance!.simulateMessage(type, data) })

    it('refetches when the stream connects, to pick up tasks created before it', async () => {
      const { respond, numbers } = renderTasks()
      await respond(0, [doneTask(1)])
      await send('ping', 'connected')
      await respond(1, [doneTask(1), doneTask(2)])
      await waitFor(() => expect(numbers()).toEqual([1, 2]))
    })

    it('does not let an older in-flight response remove tasks added by events', async () => {
      const { result, requests, respond, numbers } = renderTasks()
      await respond(0, [doneTask(1)])
      await act(async () => { void result.current.tasks.refetch() })
      await waitFor(() => expect(requests).toHaveLength(2))
      await send('task.created', created(doneTask(2)))
      await respond(1, [doneTask(1)])
      expect(numbers()).toEqual([1, 2])
      await respond(2, [doneTask(1), doneTask(2)])
      await waitFor(() => expect(queryClient.isFetching()).toBe(0))
      expect(numbers()).toEqual([1, 2])
    })

    it('replaces an older in-flight response when the event is our own mutation', async () => {
      const { result, requests, respond, numbers } = renderTasks()
      await respond(0, [doneTask(1)])
      await act(async () => { void result.current.tasks.refetch() })
      await waitFor(() => expect(requests).toHaveLength(2))
      result.current.events.trackMutation('own')
      await send('task.created', created(doneTask(2), 'own'))
      await respond(1, [doneTask(1)])
      await respond(2, [doneTask(1), doneTask(2)])
      await waitFor(() => expect(numbers()).toEqual([1, 2]))
    })

    it('does not show a partial list when events arrive during the first load', async () => {
      const { requests, respond, numbers } = renderTasks()
      await waitFor(() => expect(requests).toHaveLength(1))
      await send('task.created', created(doneTask(2)))
      expect(numbers()).toBeUndefined()
      await respond(0, [doneTask(1)])
      await respond(1, [doneTask(1), doneTask(2)])
      await waitFor(() => expect(numbers()).toEqual([1, 2]))
    })

    it('does not refetch for events when no request is in flight', async () => {
      const { requests, respond, numbers } = renderTasks()
      await respond(0, [doneTask(1)])
      await send('task.created', created(doneTask(2)))
      await waitFor(() => expect(numbers()).toEqual([1, 2]))
      expect(requests).toHaveLength(1)
    })
  })
})
