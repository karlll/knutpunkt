import { createContext, useContext } from 'react'

interface TaskEventsContextValue {
  trackMutation: (clientMutationId: string) => void
}

export const TaskEventsContext = createContext<TaskEventsContextValue | null>(null)

export function useTaskEvents() {
  const context = useContext(TaskEventsContext)
  if (!context) {
    throw new Error('useTaskEvents must be used within TaskEventsProvider')
  }
  return context
}
