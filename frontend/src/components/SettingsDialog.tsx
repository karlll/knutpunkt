import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import { useSettings, type AppSettings } from '@/hooks/useSettings'
import { BackendSettingsDialog } from './BackendSettingsDialog'
import { api, type SettingsResponse } from '@/lib/api'
import { useThemeStore, type Theme } from '@/stores/themeStore'
import './SettingsDialog.css'

interface SettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SettingsDialog({ open, onOpenChange }: SettingsDialogProps) {
  const [settings, updateSettings] = useSettings()
  const [formData, setFormData] = useState<AppSettings>(settings)
  const [titleValue, setTitleValue] = useState('')
  const [doneValue, setDoneValue] = useState(String(settings.maxDoneTasksVisible))
  const [doneError, setDoneError] = useState(false)
  const [titleError, setTitleError] = useState<'empty' | 'save' | null>(null)
  const [titleDirty, setTitleDirty] = useState(false)
  const titleDirtyRef = useRef(false)
  const titleSavingRef = useRef(false)
  const closeAfterTitleSaveRef = useRef(false)
  const [backendSettingsOpen, setBackendSettingsOpen] = useState(false)
  const theme = useThemeStore((state) => state.theme)
  const setTheme = useThemeStore((state) => state.setTheme)
  const queryClient = useQueryClient()

  const { data: backendSettings, isError: settingsLoadError, refetch: refetchSettings } = useQuery({
    queryKey: ['backendSettings'],
    queryFn: () => api.settings.get(),
    staleTime: 5 * 60 * 1000,
  })

  const titleMutation = useMutation({
    mutationFn: (newTitle: string) => api.settings.update('title', newTitle),
    onSuccess: (_result, savedTitle) => {
      titleSavingRef.current = false
      titleDirtyRef.current = false
      setTitleDirty(false)
      setTitleValue(savedTitle)
      setTitleError(null)
      queryClient.setQueryData<SettingsResponse>(['backendSettings'], (current) => current && ({
        ...current,
        settings: current.settings.map((setting) =>
          setting.key === 'title' ? { ...setting, value: savedTitle } : setting
        ),
      }))
      void queryClient.invalidateQueries({ queryKey: ['backendSettings'] })
      if (closeAfterTitleSaveRef.current) {
        closeAfterTitleSaveRef.current = false
        onOpenChange(false)
      }
    },
    onError: () => {
      titleSavingRef.current = false
      closeAfterTitleSaveRef.current = false
      setTitleError('save')
    },
  })

  const backendTitle =
    backendSettings?.settings.find((s) => s.key === 'title')?.value ?? 'Knutpunkt'

  // Sync form data with settings when dialog opens
  useEffect(() => {
    if (open) {
      setFormData(settings)
      setDoneValue(String(settings.maxDoneTasksVisible))
      setDoneError(false)
    }
    // Only re-initialize when dialog opens, not when backend data re-fetches
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (open && !titleDirty) setTitleValue(backendTitle)
  }, [open, backendTitle, titleDirty])

  const handleMaxTasksChange = (value: string) => {
    setDoneValue(value)
    if (/^\d+$/.test(value)) {
      const num = Number(value)
      if (num >= 1 && num <= 50) {
        setDoneError(false)
        const next = { ...formData, maxDoneTasksVisible: num }
        setFormData(next)
        updateSettings({ maxDoneTasksVisible: num })
        return
      }
    }
    setDoneError(true)
  }

  const adjustDone = (delta: number) => {
    const current = /^\d+$/.test(doneValue) ? Number(doneValue) : formData.maxDoneTasksVisible
    handleMaxTasksChange(String(Math.max(1, Math.min(50, current + delta))))
  }

  const saveTitle = (closeAfterSave = false) => {
    if (titleSavingRef.current) {
      if (closeAfterSave) closeAfterTitleSaveRef.current = true
      return
    }
    if (!titleDirtyRef.current) {
      if (closeAfterSave) onOpenChange(false)
      return
    }
    const nextTitle = titleValue.trim()
    if (!nextTitle) {
      setTitleError('empty')
      return
    }
    if (nextTitle === backendTitle) {
      titleDirtyRef.current = false
      setTitleDirty(false)
      setTitleValue(backendTitle)
      setTitleError(null)
      if (closeAfterSave) onOpenChange(false)
      return
    }
    closeAfterTitleSaveRef.current = closeAfterSave
    titleSavingRef.current = true
    setTitleError(null)
    titleMutation.mutate(nextTitle)
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) onOpenChange(true)
    else saveTitle(true)
  }

  const discardTitle = () => {
    titleDirtyRef.current = false
    setTitleDirty(false)
    setTitleValue(backendTitle)
    setTitleError(null)
  }

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="kp-settings-dialog sm:max-w-[640px]">
          <DialogHeader className="kp-settings-header">
            <DialogTitle>Settings</DialogTitle>
            <DialogDescription>Changes save as you make them</DialogDescription>
          </DialogHeader>

          <div className="kp-settings-body">
            <div className="kp-settings-row">
              <div className="kp-settings-label">
                <Label htmlFor="app-title">Board title</Label>
                <p>Shown in the header and browser tab. Replaces the server&apos;s default title.</p>
              </div>
              <Input
                id="app-title"
                type="text"
                value={titleValue}
                onChange={(event) => {
                  titleDirtyRef.current = true
                  setTitleDirty(true)
                  setTitleValue(event.target.value)
                }}
                onBlur={() => saveTitle()}
                readOnly={titleMutation.isPending}
                disabled={!backendSettings}
                aria-invalid={titleError !== null}
                aria-describedby={titleError ? 'title-save-error' : undefined}
              />
            </div>
            {titleError && (
              <div className="kp-settings-error">
                <p id="title-save-error" role="alert">
                  {titleError === 'empty'
                    ? 'Enter a board title.'
                    : "Couldn't save the board title. Check the server and try again."}
                </p>
                {titleError === 'save' && (
                  <button type="button" onClick={() => saveTitle()}>Try again</button>
                )}
                <button type="button" onClick={discardTitle}>Discard title change</button>
              </div>
            )}
            {settingsLoadError && !backendSettings && (
              <div className="kp-settings-error">
                <p role="alert">Couldn&apos;t load the board title.</p>
                <button type="button" onClick={() => void refetchSettings()}>Try again</button>
              </div>
            )}

            <div className="kp-settings-row">
              <div className="kp-settings-label">
                <Label id="appearance">Appearance</Label>
                <p>Follow your system, or pick one</p>
              </div>
              <div className="kp-theme-segment" role="radiogroup" aria-labelledby="appearance">
                {(['system', 'light', 'dark'] as Theme[]).map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={theme === value}
                    onClick={() => setTheme(value)}
                  >
                    {value[0].toUpperCase() + value.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            <div className="kp-settings-row">
              <div className="kp-settings-label">
                <Label htmlFor="vim-mode">Vim keybindings</Label>
                <p>In the Markdown editor</p>
              </div>
              <Switch
                id="vim-mode"
                checked={formData.vimMode}
                onCheckedChange={(checked) => {
                  const next = { ...formData, vimMode: checked }
                  setFormData(next)
                  updateSettings({ vimMode: checked })
                }}
              />
            </div>

            <div className="kp-settings-row">
              <div className="kp-settings-label">
                <Label htmlFor="max-done-tasks">Done cards shown</Label>
                <p>Done cards beyond this limit appear in the archive</p>
                {doneError && <p className="kp-settings-error" role="alert">Pick a number from 1 to 50.</p>}
              </div>
              <div className={`kp-done-stepper${doneError ? ' kp-done-stepper-error' : ''}`}>
                <button type="button" aria-label="Fewer" onClick={() => adjustDone(-1)}>−</button>
                <Input
                  id="max-done-tasks"
                  type="text"
                  inputMode="numeric"
                  value={doneValue}
                  onChange={(event) => handleMaxTasksChange(event.target.value)}
                  aria-invalid={doneError}
                />
                <button type="button" aria-label="More" onClick={() => adjustDone(1)}>+</button>
              </div>
            </div>

            <button type="button" className="kp-server-settings-link" aria-label="Server settings" onClick={() => setBackendSettingsOpen(true)}>
              <span>
                <b>Server settings</b>
                <span>Port, storage folder, terminal. Read-only.</span>
              </span>
              <span aria-hidden="true">›</span>
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <BackendSettingsDialog open={backendSettingsOpen} onOpenChange={setBackendSettingsOpen} />
    </>
  )
}
