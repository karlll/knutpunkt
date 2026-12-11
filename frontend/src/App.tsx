import { useMemo, useCallback, useState, useEffect } from 'react'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { KanbanBoard } from '@/components/kanban/KanbanBoard'
import { TaskEventsProvider } from '@/contexts/TaskEventsContext'
import { TabView, type Tab } from '@/components/TabView'
import { Terminal } from '@/components/terminal/Terminal'
import { TerminalDialog } from '@/components/terminal/TerminalDialog'
import { Header } from '@/components/Header'
import { useTerminalStore } from '@/stores/terminalStore'
import { api } from '@/lib/api'
import { useApplyTheme } from '@/hooks/useResolvedTheme'
import { useWorkflowPaneStore } from '@/stores/workflowPaneStore'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
})

function AppContent() {
  useApplyTheme()
  const { pinnedSessions, unpinSession } = useTerminalStore()
  const [terminalDialogOpen, setTerminalDialogOpen] = useState(false)
  const [createTaskDialogOpen, setCreateTaskDialogOpen] = useState(false)
  const [activeTab, setActiveTab] = useState('kanban')
  const [taskFilter, setTaskFilter] = useState('')
  const setWorkflowExpanded = useWorkflowPaneStore((state) => state.setExpanded)

  // Fetch backend settings to check if terminal is enabled
  const { data: backendSettings } = useQuery({
    queryKey: ['backendSettings'],
    queryFn: () => api.settings.get(),
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
    retry: false, // Don't retry on failure
  })

  // Query for active terminal sessions
  const { data: sessions } = useQuery({
    queryKey: ['terminalSessions'],
    queryFn: () => api.terminal.listSessions(),
    refetchInterval: 5000, // Refresh every 5 seconds
  })

  // Extract settings from backend
  const terminalEnabled =
    backendSettings?.settings.find((s) => s.key === 'terminal.enabled')?.value === 'true'
  const appTitle =
    backendSettings?.settings.find((s) => s.key === 'title')?.value || 'Knutpunkt'
  const projectPath =
    backendSettings?.settings.find((s) => s.key === 'project.path')?.value

  // Update document title when app title changes
  useEffect(() => {
    document.title = appTitle
  }, [appTitle])

  const handleCloseTerminalTab = useCallback(
    (sessionId: string) => {
      unpinSession(sessionId)
    },
    [unpinSession]
  )

  const tabs = useMemo<Tab[]>(() => {
    const kanbanTab: Tab = {
      id: 'kanban',
      label: 'Kanban Board',
      content: (
        <KanbanBoard
          createDialogOpen={createTaskDialogOpen}
          onCreateDialogChange={setCreateTaskDialogOpen}
          filter={taskFilter}
        />
      ),
      closable: false,
    }

    // Get pinned sessions and create tabs for them
    const pinnedSessionTabs: Tab[] = []
    if (sessions) {
      sessions.forEach((session) => {
        if (pinnedSessions.has(session.id)) {
          pinnedSessionTabs.push({
            id: session.id,
            label: session.name,
            content: (
              <div className="flex-1 flex flex-col overflow-hidden p-4">
                <Terminal key={session.id} sessionId={session.id} />
              </div>
            ),
            closable: true,
          })
        }
      })
    }

    return [kanbanTab, ...pinnedSessionTabs]
  }, [sessions, pinnedSessions, createTaskDialogOpen, taskFilter])

  const handleTabClose = useCallback(
    (tabId: string) => {
      // When a terminal tab is closed, unpin the session
      if (tabId !== 'kanban') {
        handleCloseTerminalTab(tabId)
      }
    },
    [handleCloseTerminalTab]
  )

  const handleSwitchToTab = useCallback((tabId: string) => {
    setActiveTab(tabId)
    setTerminalDialogOpen(false)
  }, [])

  return (
    <div className="h-screen flex flex-col">
      <Header
        title={appTitle}
        projectPath={projectPath}
        filter={taskFilter}
        onFilterChange={setTaskFilter}
        onCreateTask={() => {
          setActiveTab('kanban')
          setCreateTaskDialogOpen(true)
        }}
        onOpenWorkflow={() => {
          setActiveTab('kanban')
          setWorkflowExpanded(true)
        }}
        onOpenTerminal={() => setTerminalDialogOpen(true)}
        terminalEnabled={terminalEnabled}
      />
      <TabView
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onTabClose={handleTabClose}
      />
      <TerminalDialog
        open={terminalDialogOpen}
        onOpenChange={setTerminalDialogOpen}
        onSwitchToTab={handleSwitchToTab}
      />
    </div>
  )
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TaskEventsProvider>
        <AppContent />
      </TaskEventsProvider>
    </QueryClientProvider>
  )
}

export default App
