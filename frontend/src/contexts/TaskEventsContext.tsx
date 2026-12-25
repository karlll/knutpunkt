import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { components } from '@/types/api'
import { TaskEventsContext } from './taskEvents'

type Task = components['schemas']['Task']
type TaskEvent = components['schemas']['TaskEvent']

interface TaskEventsProviderProps {
  children: ReactNode
  enabled?: boolean
}

/**
 * Provider that manages a single SSE connection for task events.
 * Should be placed at the app level to ensure only one connection exists.
 */
export function TaskEventsProvider({ children, enabled = true }: TaskEventsProviderProps) {
  const queryClient = useQueryClient()
  const eventSourceRef = useRef<EventSource | null>(null)
  const reconnectTimeoutRef = useRef<number | null>(null)
  const reconnectDelayRef = useRef(1000)
  const pendingMutationsRef = useRef<Set<string>>(new Set())

  const trackMutation = (clientMutationId: string) => {
    pendingMutationsRef.current.add(clientMutationId)

    setTimeout(() => {
      pendingMutationsRef.current.delete(clientMutationId)
    }, 30000)
  }

  const connect = useCallback(function connect() {
    if (!enabled) return

    const apiBase = import.meta.env.VITE_API_BASE_URL || '/api/v1'
    const eventSource = new EventSource(`${apiBase}/events/tasks`)

    const refetchTasks = async () => {
      // Invalidating replaces a running refetch, but would reuse an initial load. Cancel only
      // that one: cancelling restores the pre-fetch data, dropping events applied since.
      if (queryClient.getQueryData(['tasks']) === undefined) {
        await queryClient.cancelQueries({ queryKey: ['tasks'] })
      }
      await queryClient.invalidateQueries({ queryKey: ['tasks'] })
    }

    // A list request already in flight may predate this event and would overwrite it.
    const replaceInFlightFetch = () => {
      if (queryClient.isFetching({ queryKey: ['tasks'] }) > 0) void refetchTasks()
    }

    eventSource.onopen = () => {
      console.log('[SSE] Connected to task events')
      reconnectDelayRef.current = 1000
    }

    eventSource.addEventListener('task.created', (event) => {
      try {
        const data: TaskEvent = JSON.parse(event.data)
        replaceInFlightFetch()

        if (data.clientMutationId && pendingMutationsRef.current.has(data.clientMutationId)) {
          console.log('[SSE] Skipping own task.created event:', data.clientMutationId)
          pendingMutationsRef.current.delete(data.clientMutationId)
          return
        }

        console.log('[SSE] task.created:', data.taskId)

        queryClient.setQueryData<Task[]>(['tasks'], (old) => {
          if (!old || old.some(t => t.id === data.task.id)) return old
          return [...old, data.task]
        })
      } catch (error) {
        console.error('[SSE] Failed to parse task.created event:', error)
      }
    })

    eventSource.addEventListener('task.updated', (event) => {
      try {
        const data: TaskEvent = JSON.parse(event.data)
        replaceInFlightFetch()

        if (data.clientMutationId && pendingMutationsRef.current.has(data.clientMutationId)) {
          console.log('[SSE] Skipping own task.updated event:', data.clientMutationId)
          pendingMutationsRef.current.delete(data.clientMutationId)
          return
        }

        console.log('[SSE] task.updated:', data.taskId)

        queryClient.setQueryData<Task[]>(['tasks'], (old) =>
          old?.map(task => task.id === data.taskId ? data.task : task)
        )
      } catch (error) {
        console.error('[SSE] Failed to parse task.updated event:', error)
      }
    })

    eventSource.addEventListener('task.deleted', (event) => {
      try {
        const data: TaskEvent = JSON.parse(event.data)
        replaceInFlightFetch()

        if (data.clientMutationId && pendingMutationsRef.current.has(data.clientMutationId)) {
          console.log('[SSE] Skipping own task.deleted event:', data.clientMutationId)
          pendingMutationsRef.current.delete(data.clientMutationId)
          return
        }

        console.log('[SSE] task.deleted:', data.taskId)

        queryClient.setQueryData<Task[]>(['tasks'], (old) =>
          old?.filter(task => task.id !== data.taskId)
        )
      } catch (error) {
        console.error('[SSE] Failed to parse task.deleted event:', error)
      }
    })

    // Handle heartbeat events (for keepalive - no action needed)
    eventSource.addEventListener('heartbeat', () => {
      console.debug('[SSE] Heartbeat received')
    })

    // The server pings once subscribed. It does not replay events, so refetch to pick up
    // anything that changed before this connection or while reconnecting.
    eventSource.addEventListener('ping', () => {
      console.log('[SSE] Ping received - connection active')
      void refetchTasks()
    })

    eventSource.onerror = (error) => {
      console.error('[SSE] Connection error:', error)
      eventSource.close()

      const delay = Math.min(reconnectDelayRef.current, 30000)
      console.log(`[SSE] Reconnecting in ${delay}ms...`)

      reconnectTimeoutRef.current = window.setTimeout(() => {
        reconnectDelayRef.current *= 2
        connect()
      }, delay)
    }

    eventSourceRef.current = eventSource
  }, [enabled, queryClient])

  useEffect(() => {
    if (enabled) {
      connect()
    }

    return () => {
      if (eventSourceRef.current) {
        console.log('[SSE] Disconnecting')
        eventSourceRef.current.close()
        eventSourceRef.current = null
      }

      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current)
        reconnectTimeoutRef.current = null
      }
    }
  }, [enabled, connect])

  return (
    <TaskEventsContext.Provider value={{ trackMutation }}>
      {children}
    </TaskEventsContext.Provider>
  )
}
