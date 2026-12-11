import { useCallback, useId, useMemo, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Plus, Trash2, X } from 'lucide-react'
import { useTaskEvents } from '@/contexts/taskEvents'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MarkdownEditor, type MarkdownEditorRef } from '@/components/ui/markdown-editor'
import { api, type Task, type TaskStatus, type TaskPriority } from '@/lib/api'
import { useSettings } from '@/hooks/useSettings'
import { DeleteTaskDialog } from './DeleteTaskDialog'
import './task-dialog.css'

interface TaskDialogProps {
  mode: 'create' | 'edit'
  task?: Task
  open: boolean
  onOpenChange: (open: boolean) => void
  readOnly?: boolean
  initialStatus?: TaskStatus
}

const DEFAULT_FORM_DATA = {
  title: 'New Task',
  description: `# [Short descriptive title]

## Overview

[A brief overview]

## Requirements

- [requirement 1]
- [requirement 2]

## Acceptance Criteria

- [ ] [criteria 1]
- [ ] [criteria 2]`,
  status: 'planned' as TaskStatus,
  priority: 'medium' as TaskPriority,
  assignees: [] as string[],
  categories: [] as string[],
}

const statuses: { value: TaskStatus; label: string }[] = [
  { value: 'planned', label: 'Planned' },
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'done', label: 'Done' },
]
const priorities: TaskPriority[] = ['low', 'medium', 'high']

function arraysEqual(a: string[], b: string[]): boolean {
  const sortedB = [...b].sort()
  return a.length === b.length && [...a].sort().every((value, index) => value === sortedB[index])
}

function appendValue(values: string[], value: string): string[] {
  const trimmed = value.trim()
  return trimmed && !values.includes(trimmed) ? [...values, trimmed] : values
}

interface MetadataFieldProps {
  label: string
  addLabel: string
  placeholder: string
  values: string[]
  draft: string
  onDraftChange: (value: string) => void
  onAdd: () => void
  onRemove: (value: string) => void
  readOnly: boolean
}

function MetadataField({ label, addLabel, placeholder, values, draft, onDraftChange, onAdd, onRemove, readOnly }: MetadataFieldProps) {
  const [adding, setAdding] = useState(false)
  const inputId = useId()
  return (
    <div className="kp-editor-field">
      <span className="kp-editor-label">{label}</span>
      <div className="kp-editor-chips">
        {values.map((value) => (
          <span key={value} className="kp-editor-chip">
            {value}
            {!readOnly && <button type="button" aria-label={`Remove ${value} from ${label}`} onClick={() => onRemove(value)}><X size={12} aria-hidden="true" /></button>}
          </span>
        ))}
        {readOnly && values.length === 0 && <span className="kp-editor-none">None</span>}
        {!readOnly && !adding && (
          <button type="button" className={`kp-editor-add${values.length === 0 && label === 'Assignees' ? ' kp-editor-assign' : ''}`} onClick={() => setAdding(true)}>
            <Plus size={14} aria-hidden="true" /> {addLabel}
          </button>
        )}
      </div>
      {!readOnly && adding && (
        <div className="kp-editor-add-row">
          <input
            id={inputId}
            aria-label={`Add ${label === 'Assignees' ? 'assignee' : 'category'}`}
            placeholder={placeholder}
            value={draft}
            autoFocus
            onChange={(event) => onDraftChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey) {
                event.preventDefault()
                onAdd()
                setAdding(false)
              }
            }}
          />
          <button type="button" onClick={() => { onAdd(); setAdding(false) }}>Add</button>
        </div>
      )}
    </div>
  )
}

export function TaskDialog(props: TaskDialogProps) {
  if (!props.open) return null
  return <TaskDialogContent key={`${props.mode}:${props.task?.id ?? ''}`} {...props} />
}

function TaskDialogContent({ mode, task, open, onOpenChange, readOnly = false, initialStatus = 'planned' }: TaskDialogProps) {
  const queryClient = useQueryClient()
  const [settings] = useSettings()
  const editorRef = useRef<MarkdownEditorRef>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const savingRef = useRef(false)
  const tabsId = useId()
  const markdownTabRef = useRef<HTMLButtonElement>(null)
  const previewTabRef = useRef<HTMLButtonElement>(null)
  const { trackMutation } = useTaskEvents()
  const [showConfirmClose, setShowConfirmClose] = useState(false)
  const [showConfirmDelete, setShowConfirmDelete] = useState(false)
  const [preview, setPreview] = useState(false)
  const [initialFormData] = useState(() => mode === 'edit' && task ? {
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority,
    assignees: task.assignees,
    categories: task.categories,
  } : { ...DEFAULT_FORM_DATA, status: initialStatus })
  const [formData, setFormData] = useState(initialFormData)
  const [newAssignee, setNewAssignee] = useState('')
  const [newCategory, setNewCategory] = useState('')

  const hasUnsavedChanges = useMemo(() => !readOnly && (
    initialFormData.title !== formData.title ||
    initialFormData.description !== formData.description ||
    initialFormData.status !== formData.status ||
    initialFormData.priority !== formData.priority ||
    !arraysEqual(initialFormData.assignees, formData.assignees) ||
    !arraysEqual(initialFormData.categories, formData.categories) ||
    newAssignee.trim() !== '' || newCategory.trim() !== ''
  ), [readOnly, initialFormData, formData, newAssignee, newCategory])

  const handleCloseAttempt = useCallback(() => {
    if (hasUnsavedChanges) setShowConfirmClose(true)
    else onOpenChange(false)
  }, [hasUnsavedChanges, onOpenChange])

  const handleEscapeKeyDown = useCallback((event: KeyboardEvent) => {
    if (editorRef.current?.hasFocus() && editorRef.current.isInVimEditMode()) {
      event.preventDefault()
      event.stopPropagation()
      editorRef.current.exitVimEditMode()
    } else if (hasUnsavedChanges) {
      event.preventDefault()
      setShowConfirmClose(true)
    }
  }, [hasUnsavedChanges])

  const createTaskMutation = useMutation({
    mutationFn: (data: typeof formData) => {
      const clientMutationId = crypto.randomUUID()
      trackMutation(clientMutationId)
      return api.tasks.create({ ...data, order: 1 }, clientMutationId)
    },
    onError: () => { savingRef.current = false },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      onOpenChange(false)
    },
  })

  const updateTaskMutation = useMutation({
    mutationFn: (data: typeof formData) => {
      if (!task) throw new Error('Cannot update a task without an id')
      const clientMutationId = crypto.randomUUID()
      trackMutation(clientMutationId)
      return api.tasks.update(task.id, data, clientMutationId)
    },
    onError: () => { savingRef.current = false },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      onOpenChange(false)
    },
  })

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (readOnly || savingRef.current) return
    const data = {
      ...formData,
      assignees: appendValue(formData.assignees, newAssignee),
      categories: appendValue(formData.categories, newCategory),
    }
    savingRef.current = true
    if (mode === 'create') createTaskMutation.mutate(data)
    else updateTaskMutation.mutate(data)
  }

  const isPending = mode === 'create' ? createTaskMutation.isPending : updateTaskMutation.isPending
  const saveFailed = mode === 'create' ? createTaskMutation.isError : updateTaskMutation.isError
  const dialogTitle = readOnly ? 'View task' : mode === 'create' ? 'New task' : 'Edit task'
  const switchTab = (nextPreview: boolean) => {
    setPreview(nextPreview)
    const target = nextPreview ? previewTabRef : markdownTabRef
    target.current?.focus()
  }

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => {
        if (!next) handleCloseAttempt()
        else onOpenChange(true)
      }}>
        <DialogContent
          size="full"
          className="kp-task-dialog"
          overlayClassName="kp-task-dialog-overlay"
          onOpenAutoFocus={(event) => {
            if (!readOnly) {
              event.preventDefault()
              titleRef.current?.focus()
            }
          }}
          onEscapeKeyDown={handleEscapeKeyDown}
          onKeyDown={(event) => {
            if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) event.stopPropagation()
          }}
          onKeyDownCapture={(event) => {
            if (!readOnly && !event.nativeEvent.isComposing && event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
              event.preventDefault()
              event.stopPropagation()
              if (!savingRef.current) formRef.current?.requestSubmit()
            }
          }}
        >
          <header className="kp-editor-header">
            <DialogTitle>{dialogTitle}</DialogTitle>
            {task && <span className="kp-editor-id">#{task.number}</span>}
            <DialogDescription className="sr-only">
              {readOnly ? 'View task details.' : 'Edit the task title, description and metadata.'}
            </DialogDescription>
          </header>
          <form ref={formRef} onSubmit={handleSubmit} className="kp-editor-form">
            <div className="kp-editor-body">
              <div className="kp-editor-main">
                <div className="kp-editor-field">
                  <label className="kp-editor-label" htmlFor={`${tabsId}-title`}>Title</label>
                  <input
                    ref={titleRef}
                    id={`${tabsId}-title`}
                    className="kp-editor-title-input"
                    value={formData.title}
                    onChange={(event) => setFormData({ ...formData, title: event.target.value })}
                    required
                    disabled={readOnly}
                  />
                </div>
                <div className="kp-editor-description">
                  <div className="kp-editor-description-header">
                    <span className="kp-editor-label">Description</span>
                    <div className="kp-editor-tabs" role="tablist" aria-label="Description view" onKeyDown={(event) => {
                      if (event.key === 'ArrowLeft' || event.key === 'Home') {
                        event.preventDefault()
                        switchTab(false)
                      } else if (event.key === 'ArrowRight' || event.key === 'End') {
                        event.preventDefault()
                        switchTab(true)
                      }
                    }}>
                      <button ref={markdownTabRef} type="button" role="tab" id={`${tabsId}-markdown-tab`} aria-controls={`${tabsId}-markdown-panel`} aria-selected={!preview} tabIndex={preview ? -1 : 0} onClick={() => setPreview(false)}>Markdown</button>
                      <button ref={previewTabRef} type="button" role="tab" id={`${tabsId}-preview-tab`} aria-controls={`${tabsId}-preview-panel`} aria-selected={preview} tabIndex={preview ? 0 : -1} onClick={() => setPreview(true)}>Preview</button>
                    </div>
                  </div>
                  <div id={`${tabsId}-markdown-panel`} role="tabpanel" aria-labelledby={`${tabsId}-markdown-tab`} hidden={preview}>
                    <MarkdownEditor
                      ref={editorRef}
                      id={`${tabsId}-description`}
                      value={formData.description}
                      onChange={(value) => setFormData({ ...formData, description: value })}
                      vimMode={settings.vimMode}
                      readOnly={readOnly}
                      hidden={preview}
                      className="kp-editor-markdown"
                    />
                  </div>
                  <div id={`${tabsId}-preview-panel`} role="tabpanel" aria-labelledby={`${tabsId}-preview-tab`} hidden={!preview} tabIndex={0} className="kp-editor-preview">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{formData.description}</ReactMarkdown>
                  </div>
                </div>
              </div>
              <aside className="kp-editor-sidebar" aria-label="Task metadata">
                <div className="kp-editor-field">
                  <label className="kp-editor-label" htmlFor={`${tabsId}-status`}>Status</label>
                  <Select value={formData.status} onValueChange={(value: TaskStatus) => setFormData({ ...formData, status: value })} disabled={readOnly}>
                    <SelectTrigger id={`${tabsId}-status`} className="kp-editor-status"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {statuses.map(({ value, label }) => (
                        <SelectItem key={value} value={value}><span className={`kp-editor-status-dot kp-editor-status-${value}`} aria-hidden="true" />{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <fieldset className="kp-editor-field kp-editor-priority-field">
                  <legend className="kp-editor-label">Priority</legend>
                  <div className="kp-editor-priorities">
                    {priorities.map((priority) => (
                      <label key={priority}>
                        <input type="radio" name={`${tabsId}-priority`} value={priority} checked={formData.priority === priority} disabled={readOnly} onChange={() => setFormData({ ...formData, priority })} />
                        <span>{priority[0].toUpperCase() + priority.slice(1)}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <MetadataField
                  label="Assignees" addLabel="Assign" placeholder="Add assignee..." values={formData.assignees} draft={newAssignee} onDraftChange={setNewAssignee}
                  onAdd={() => { setFormData((current) => ({ ...current, assignees: appendValue(current.assignees, newAssignee) })); setNewAssignee('') }}
                  onRemove={(value) => setFormData((current) => ({ ...current, assignees: current.assignees.filter((item) => item !== value) }))}
                  readOnly={readOnly}
                />
                <MetadataField
                  label="Categories" addLabel="Add" placeholder="Add category..." values={formData.categories} draft={newCategory} onDraftChange={setNewCategory}
                  onAdd={() => { setFormData((current) => ({ ...current, categories: appendValue(current.categories, newCategory) })); setNewCategory('') }}
                  onRemove={(value) => setFormData((current) => ({ ...current, categories: current.categories.filter((item) => item !== value) }))}
                  readOnly={readOnly}
                />
              </aside>
            </div>
            {saveFailed && <p className="kp-editor-error" role="alert">Couldn't save the task. Check the server and try again.</p>}
            <footer className="kp-editor-footer">
              {readOnly ? <button className="kp-editor-secondary kp-editor-close" type="button" onClick={() => onOpenChange(false)}>Close</button> : <>
                {mode === 'edit' && <button className="kp-editor-delete" type="button" onClick={() => setShowConfirmDelete(true)}><Trash2 size={16} aria-hidden="true" />Delete task</button>}
                <div className="kp-editor-footer-actions">
                  <button className="kp-editor-secondary" type="button" onClick={handleCloseAttempt}>Cancel</button>
                  <button className="kp-editor-primary" type="submit" disabled={isPending} title="Save (⌘↵ or Ctrl+Enter)" aria-keyshortcuts="Meta+Enter Control+Enter">
                    {isPending ? mode === 'create' ? 'Creating...' : 'Saving...' : mode === 'create' ? 'Create task' : 'Save changes'}
                  </button>
                </div>
              </>}
            </footer>
          </form>
        </DialogContent>
      </Dialog>
      <AlertDialog open={showConfirmClose} onOpenChange={setShowConfirmClose}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Unsaved Changes</AlertDialogTitle>
            <AlertDialogDescription>There's unsaved changes. Close anyway?</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setShowConfirmClose(false); onOpenChange(false) }}>Close Anyway</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <DeleteTaskDialog task={task ?? null} open={showConfirmDelete} onOpenChange={setShowConfirmDelete} onDeleted={() => onOpenChange(false)} />
    </>
  )
}
