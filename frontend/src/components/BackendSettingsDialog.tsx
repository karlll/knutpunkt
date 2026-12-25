import type { ReactNode } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { ArrowLeftIcon, CopyIcon, ExclamationTriangleIcon, ReloadIcon } from '@radix-ui/react-icons'
import './SettingsDialog.css'

interface BackendSettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function BackendSettingsDialog({ open, onOpenChange }: BackendSettingsDialogProps) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['backendSettings'],
    queryFn: () => api.settings.get(),
    enabled: open, // Only fetch when dialog is open
    retry: false,
  })

  const setting = (key: string) => data?.settings.find((item) => item.key === key)?.value ?? ''
  const effectiveTitle = setting('title')
  const configuredTitle = setting('title.default')
  const host = setting('server.host')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="kp-settings-dialog sm:max-w-[640px]">
        <DialogHeader className="kp-server-header">
          <button type="button" className="kp-server-back" aria-label="Back to settings" onClick={() => onOpenChange(false)}>
            <ArrowLeftIcon />
          </button>
          <DialogTitle>Server settings</DialogTitle>
          <DialogDescription className="sr-only">Read-only server configuration</DialogDescription>
        </DialogHeader>

        <div className="kp-server-body">
          {isLoading && <p className="kp-server-loading">Loading settings...</p>}
          {isError && (
            <div className="kp-server-error" role="alert">
              <strong>Couldn&apos;t load server settings</strong>
              <span>The server didn&apos;t answer. Check that it&apos;s still running, then try again.</span>
              <button type="button" onClick={() => void refetch()}><ReloadIcon /> Try again</button>
            </div>
          )}
          {!isLoading && !isError && data && (
            <>
              <p className="kp-server-intro">Read-only. Set with command-line flags or the config file when the server starts; flags win over the file.</p>
              <ServerGroup title="Board">
                <ServerRow label="Effective title" settingKey="title" value={effectiveTitle} note="Board title in Settings replaces the configured default" />
                <ServerRow label="Default title" settingKey="title.default" value={configuredTitle} />
              </ServerGroup>
              <ServerGroup title="Server">
                <ServerRow label="Port" settingKey="server.port" value={setting('server.port')} />
                <ServerRow label="Host" settingKey="server.host" value={host} warning={host === '0.0.0.0' ? 'Reachable from your network' : undefined} />
              </ServerGroup>
              <ServerGroup title="Tasks">
                <ServerRow label="Storage folder" settingKey="tasks.directory" value={setting('tasks.directory')} copy />
                <ServerRow label="Cache" settingKey="tasks.cacheEnabled" value={setting('tasks.cacheEnabled')} />
                <ServerRow label="Project path" settingKey="project.path" value={setting('project.path')} copy />
              </ServerGroup>
              <ServerGroup title="Terminal">
                <ServerRow label="PTY terminal" settingKey="terminal.enabled" value={setting('terminal.enabled')} />
                <ServerRow label="Idle timeout" settingKey="terminal.idleTimeoutMinutes" value={setting('terminal.idleTimeoutMinutes')} />
                <ServerRow label="Output buffer size" settingKey="terminal.outputBufferSize" value={setting('terminal.outputBufferSize')} />
              </ServerGroup>
              <ServerGroup title="SSE">
                <ServerRow label="Keepalive interval" settingKey="sse.keepaliveIntervalSeconds" value={setting('sse.keepaliveIntervalSeconds')} />
              </ServerGroup>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function ServerGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="kp-server-group">
      <h3>{title}</h3>
      <dl>{children}</dl>
    </section>
  )
}

const PATH_TAIL_LENGTH = 18

/** Long paths truncate in the middle, so the folder name at the end stays visible. */
function ServerValue({ value, isPath }: { value: string; isPath?: boolean }) {
  if (!isPath || value.length <= PATH_TAIL_LENGTH) {
    return <span className="kp-server-value" title={value}>{value}</span>
  }
  return (
    <span className="kp-server-value kp-server-path" title={value}>
      <span className="sr-only">{value}</span>
      <span className="kp-server-path-head" aria-hidden="true">{value.slice(0, -PATH_TAIL_LENGTH)}</span>
      <span aria-hidden="true">{value.slice(-PATH_TAIL_LENGTH)}</span>
    </span>
  )
}

function ServerRow({ label, settingKey, value, note, warning, copy }: {
  label: string
  settingKey: string
  value: string
  note?: string
  warning?: string
  copy?: boolean
}) {
  return (
    <div className={copy ? 'kp-server-row kp-server-row-path' : 'kp-server-row'}>
      <dt>
        {label}
        <code>{settingKey}</code>
        {note && <small>{note}</small>}
      </dt>
      <dd>
        {warning && <span className="kp-host-warning"><ExclamationTriangleIcon aria-hidden="true" />Reachable from your network</span>}
        <ServerValue value={value} isPath={copy} />
        {copy && value && (
          <button type="button" className="kp-copy-button" aria-label="Copy path" title="Copy path" onClick={() => void navigator.clipboard?.writeText(value)}>
            <CopyIcon />
          </button>
        )}
      </dd>
    </div>
  )
}
