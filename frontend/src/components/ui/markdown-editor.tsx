import { useCallback, useEffect, useRef, forwardRef, useImperativeHandle, useState } from 'react'
import { EditorView, basicSetup } from 'codemirror'
import { markdown } from '@codemirror/lang-markdown'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import { vim, Vim, getCM, type CodeMirror, type CodeMirrorV } from '@replit/codemirror-vim'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'

type VimMode = 'NORMAL' | 'INSERT' | 'VISUAL' | 'VISUAL LINE' | 'VISUAL BLOCK' | 'REPLACE'

// Replaces the default highlighting: weight and background only, no colour.
const markdownHighlight = HighlightStyle.define([
  { tag: tags.heading, fontWeight: '600' },
  { tag: tags.strong, fontWeight: '600' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.monospace, backgroundColor: 'var(--kp-chip)', borderRadius: '3px' },
])

function hasVimState(cm: CodeMirror | null): cm is CodeMirrorV {
  return Boolean(cm?.state.vim)
}

interface MarkdownEditorProps {
  value: string
  onChange: (value: string) => void
  vimMode?: boolean
  readOnly?: boolean
  className?: string
  id?: string
  hidden?: boolean
}

export interface MarkdownEditorRef {
  hasFocus: () => boolean
  isVimInsertMode: () => boolean
  exitVimInsertMode: () => void
  isInVimEditMode: () => boolean
  exitVimEditMode: () => void
}

export const MarkdownEditor = forwardRef<MarkdownEditorRef, MarkdownEditorProps>(({
  value,
  onChange,
  vimMode = false,
  readOnly = false,
  className,
  id,
  hidden = false,
}, ref) => {
  const editorRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const onChangeRef = useRef(onChange)
  const valueRef = useRef(value)
  const [currentVimMode, setCurrentVimMode] = useState<VimMode>('NORMAL')

  // Helper function to get current VIM mode from editor state
  const getVimMode = useCallback((): VimMode => {
    if (!viewRef.current || !vimMode) return 'NORMAL'

    const cm = getCM(viewRef.current)
    if (!cm?.state?.vim) return 'NORMAL'

    const vimState = cm.state.vim

    if (vimState.insertMode) return 'INSERT'
    if (vimState.visualMode) {
      if (vimState.visualLine) return 'VISUAL LINE'
      if (vimState.visualBlock) return 'VISUAL BLOCK'
      return 'VISUAL'
    }
    // Check for replace mode - codemirror-vim uses 'replace' property
    if ('replace' in vimState && vimState.replace) return 'REPLACE'

    return 'NORMAL'
  }, [vimMode])

  // Expose methods to parent via ref
  useImperativeHandle(ref, () => ({
    hasFocus: () => {
      return viewRef.current?.hasFocus ?? false
    },
    isVimInsertMode: () => {
      if (!viewRef.current || !vimMode) return false
      const vimState = getCM(viewRef.current)?.state.vim
      return vimState?.insertMode ?? false
    },
    exitVimInsertMode: () => {
      if (!viewRef.current || !vimMode) return
      const cm = getCM(viewRef.current)
      if (hasVimState(cm)) {
        Vim.exitInsertMode(cm)
        viewRef.current.focus()
      }
    },
    isInVimEditMode: () => {
      if (!vimMode || !viewRef.current) return false
      const mode = getVimMode()
      return mode !== 'NORMAL'
    },
    exitVimEditMode: () => {
      if (!viewRef.current || !vimMode) return
      const cm = getCM(viewRef.current)
      if (cm && cm.state.vim) {
        // Send Escape to VIM to exit current mode
        Vim.handleKey(cm, '<Esc>', 'user')
        viewRef.current.focus()
      }
    },
  }), [vimMode, getVimMode])

  // Keep onChange ref up to date
  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  useEffect(() => {
    valueRef.current = value
  }, [value])

  useEffect(() => {
    if (!editorRef.current) return

    // Build extensions array
    const extensions = [
      basicSetup,
      markdown(),
      syntaxHighlighting(markdownHighlight),
      EditorView.theme({
        '&': { backgroundColor: 'var(--kp-code)', color: 'var(--kp-text)' },
        '.cm-scroller': { fontFamily: 'var(--kp-font-mono)' },
        '.cm-content span': { color: 'var(--kp-text)' },
        '.cm-gutters': {
          backgroundColor: 'var(--kp-code)',
          color: 'var(--kp-muted)',
          border: 'none',
        },
        '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--kp-chip)' },
        '.cm-cursor': { borderLeftColor: 'var(--kp-text)' },
        '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
          backgroundColor: 'var(--kp-accent-soft)',
        },
      }),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({
        ...(id ? { id } : {}),
        'aria-label': 'Description',
        ...(readOnly ? { 'aria-readonly': 'true' } : {}),
      }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          const newValue = update.state.doc.toString()
          onChangeRef.current(newValue)
        }
        // Track VIM mode changes
        if (vimMode) {
          const mode = getVimMode()
          setCurrentVimMode(mode)
        }
      }),
    ]

    // Add vim mode if enabled
    if (vimMode) {
      extensions.push(vim())
    }

    // Add read-only mode if enabled
    if (readOnly) {
      extensions.push(EditorView.editable.of(false))
    }

    // Create editor view
    const view = new EditorView({
      doc: valueRef.current,
      extensions,
      parent: editorRef.current,
    })

    viewRef.current = view

    // Cleanup on unmount
    return () => {
      view.destroy()
      viewRef.current = null
    }
  }, [vimMode, readOnly, getVimMode, id])

  useEffect(() => {
    if (!hidden) viewRef.current?.requestMeasure()
  }, [hidden])

  // Update editor content when value prop changes externally (but not from user typing)
  useEffect(() => {
    if (viewRef.current) {
      const currentValue = viewRef.current.state.doc.toString()
      if (currentValue !== value) {
        viewRef.current.dispatch({
          changes: {
            from: 0,
            to: currentValue.length,
            insert: value,
          },
        })
      }
    }
  }, [value])

  return (
    <div className="space-y-1" hidden={hidden}>
      <div
        className={cn(
          'rounded-md border border-input overflow-hidden',
          '[&_.cm-editor]:outline-none',
          '[&_.cm-editor]:h-[300px]',
          '[&_.cm-scroller]:h-full',
          '[&_.cm-scroller]:overflow-auto',
          '[&_.cm-scroller]:font-mono',
          '[&_.cm-scroller]:text-sm',
          readOnly && '[&_.cm-editor]:bg-muted/50 [&_.cm-editor]:cursor-not-allowed',
          className
        )}
        ref={editorRef}
      />
      {vimMode && (
        <div className="flex items-center justify-end gap-2 px-1">
          <Badge
            variant="outline"
            className="font-mono text-[10px] px-2 py-0"
            data-testid="vim-mode-indicator"
          >
            {currentVimMode}
          </Badge>
        </div>
      )}
    </div>
  )
})

MarkdownEditor.displayName = 'MarkdownEditor'
