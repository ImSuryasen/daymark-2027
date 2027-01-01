import { useEffect, useRef, useState } from 'react'
import {
  Bold,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline,
  Undo2,
} from 'lucide-react'
import Quill, { Delta } from 'quill'
import 'quill/dist/quill.core.css'
import { noteFormat, noteLimit, type Notes } from './model'
import './notes-editor.css'

const tools = [
  ['Heading', Heading2, 'header', 2],
  ['Bold', Bold, 'bold', true],
  ['Italic', Italic, 'italic', true],
  ['Underline', Underline, 'underline', true],
  ['Strikethrough', Strikethrough, 'strike', true],
  ['Bulleted list', List, 'list', 'bullet'],
  ['Numbered list', ListOrdered, 'list', 'ordered'],
] as const

export default function NotesEditor({
  value,
  onChange,
}: {
  value: Notes
  onChange: (next: Notes) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const editor = useRef<Quill | null>(null)
  const initial = useRef(value)
  const [expanded, expand] = useState(false)
  const [active, setActive] = useState<Record<string, unknown>>({})
  const length = value.notes.length
  const excess = length - noteLimit
  useEffect(() => {
    const container = host.current!
    const element = document.createElement('div')
    container.append(element)
    const q = new Quill(element, {
      formats: [...new Set(tools.map(([, , format]) => format))],
      modules: { toolbar: false, history: { delay: 500 } },
      placeholder: 'Write your notes…',
    })
    editor.current = q
    q.root.setAttribute('role', 'textbox')
    q.root.setAttribute('aria-label', 'Notes')
    q.root.setAttribute('aria-multiline', 'true')
    const { notes, noteFormat: format } = initial.current
    const text = new Delta().insert(notes + '\n')
    const styles = new Delta()
    for (const { retain, attributes } of format ?? []) styles.retain(retain, attributes)
    q.setContents(text.compose(styles), 'silent')
    q.history.clear()
    const update = () => {
      const ranges = new Delta()
      for (const op of q.getContents().ops) {
        if (typeof op.insert === 'string') ranges.retain(op.insert.length, op.attributes)
      }
      ranges.chop()
      onChange({
        notes: q.getText().slice(0, -1),
        noteFormat: ranges.length() ? noteFormat.parse(ranges.ops) : undefined,
      })
    }
    const refresh = () => {
      const selection = q.getSelection()
      if (selection) setActive(q.getFormat(selection))
    }
    q.on('text-change', update)
    q.on('editor-change', refresh)
    return () => {
      q.off('text-change', update)
      q.off('editor-change', refresh)
      q.disable()
      element.remove()
      editor.current = null
    }
  }, [onChange])

  function act(command: (q: Quill) => void) {
    const q = editor.current
    if (!q) return
    q.focus({ preventScroll: true })
    command(q)
    setActive(q.getFormat())
  }
  function toggle() {
    expand(!expanded)
    requestAnimationFrame(() => {
      host.current?.parentElement?.scrollIntoView({ block: 'nearest' })
      editor.current?.focus({ preventScroll: true })
    })
  }
  return (
    <section
      className={`full notebook${expanded ? ' expanded' : ''}`}
      onKeyDown={(event) => {
        if (expanded && event.key === 'Escape') {
          event.preventDefault()
          toggle()
        }
      }}
    >
      <div className="row">
        <b>Notes</b>
        <button type="button" className="link" onClick={toggle} aria-expanded={expanded}>
          {expanded ? (
            <>
              <Minimize2 size={15} /> Back to entry
            </>
          ) : (
            <>
              <Maximize2 size={15} /> Expand
            </>
          )}
        </button>
      </div>
      <div className="notepad">
        <div
          className="note-tools"
          role="group"
          aria-label="Text formatting"
          onMouseDown={(event) => event.preventDefault()}
        >
          {tools.map(([name, Icon, format, setting]) => {
            const pressed = active[format] === setting
            return (
              <button
                key={name}
                title={name}
                type="button"
                aria-label={name}
                aria-pressed={pressed}
                onClick={() => act((q) => q.format(format, pressed ? false : setting, 'user'))}
              >
                <Icon size={17} />
              </button>
            )
          })}
          <button
            type="button"
            title="Clear formatting"
            aria-label="Clear formatting"
            onClick={() =>
              act((q) => {
                const { index, length } = q.getSelection(true)
                q.removeFormat(index, length, 'user')
              })
            }
          >
            <RemoveFormatting size={17} />
          </button>
          <button
            type="button"
            title="Undo"
            aria-label="Undo"
            onClick={() => act((q) => q.history.undo())}
          >
            <Undo2 size={17} />
          </button>
          <button
            type="button"
            title="Redo"
            aria-label="Redo"
            onClick={() => act((q) => q.history.redo())}
          >
            <Redo2 size={17} />
          </button>
        </div>
        <div className="note-body" ref={host} />
      </div>
      {excess > 0 ? (
        <small role="alert" className="error">
          Remove {excess} {excess === 1 ? 'character' : 'characters'} to save this entry.
        </small>
      ) : (
        <small className="note-count">
          {length.toLocaleString('en-US')} / {noteLimit.toLocaleString('en-US')}
        </small>
      )}
    </section>
  )
}
