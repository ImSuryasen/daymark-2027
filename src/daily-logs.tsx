import { useEffect, useRef, useState } from 'react'
import {
  Award,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  NotebookPen,
  Plus,
  RotateCcw,
} from 'lucide-react'
import type { Interactive } from './dashboard'
import {
  actionable,
  dailyLogs,
  kindLabels,
  periodName,
  pretty,
  range,
  reflectionKinds,
  scheduled,
  shift,
  today,
  toggleHabit,
  type Area,
  type Entry,
  type Reflection,
} from './model'

export type LogActions = {
  reflect: (target: Reflection) => void
  setDate: (date: string) => void
}
type LogProps = Interactive & LogActions & { rows: Entry[]; area: Area }
const icons = { Achievement: Award, Failure: RotateCcw, Learning: BookOpen }

function DayEntries({ rows, area, date, add, edit, change, busy, show }: LogProps & { show: boolean }) {
  const [expanded, expand] = useState(show)
  const { active, completed } = dailyLogs(rows, date)
  function item(r: Entry, done: boolean) {
    const habit = !r.archived && scheduled(r, date)
    return (
      <div key={r.id} className={`log-item ${r.area}`}>
        {(habit || actionable(r) || (r.kind !== 'Habit' && (r.todo || done))) && (
          <button
            className="check"
            disabled={busy}
            aria-label={`Complete ${r.title} on ${date}`}
            aria-pressed={done}
            onClick={() => change(habit ? toggleHabit(r, date) : { ...r, done: !done })}
          >
            {done && <Check size={14} />}
          </button>
        )}
        <button className="log-title" onClick={() => edit(r)}>
          <span className={done ? 'done' : ''}>{r.title}</span>
          <small>
            {r.area} · {kindLabels[r.kind] ?? r.kind}
          </small>
          {r.time && <small>{r.time}</small>}
          {r.dueDate && <small>Due {pretty(r.dueDate)}</small>}
        </button>
      </div>
    )
  }
  return (
    <td>
      <button
        className="link log-add"
        aria-label={`Add entry on ${date}`}
        disabled={busy}
        onClick={() => add({ area, date, kind: 'Task', title: '' })}
      >
        <Plus size={14} /> Add entry
      </button>
      {!show && active.map((r) => item(r, false))}
      {completed.length > 0 && (
        <>
          <button
            className="inline log-finished"
            aria-expanded={expanded}
            onClick={() => expand(!expanded)}
          >
            {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            Completed ({completed.length})
          </button>
          {expanded && completed.map((r) => item(r, true))}
        </>
      )}
    </td>
  )
}

function LogTable(props: LogProps & { show: boolean }) {
  const { data, date, period, reflect, busy, show } = props
  const single = period === 'Day'
  const start = range(date, single ? 'Day' : 'Week').start
  const dates = Array.from({ length: single ? 1 : 7 }, (_, i) => shift(start, i))
  const viewport = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const container = viewport.current
    const selected = container?.querySelector<HTMLElement>('[data-selected]')
    const labels = container?.querySelector('th')
    if (container && selected && labels) {
      const available = container.clientWidth - labels.offsetWidth
      container.scrollLeft =
        selected.offsetLeft - labels.offsetWidth - (available - selected.offsetWidth) / 2
    }
  }, [date, single])
  const now = today()
  return (
    <div className="log-scroll" ref={viewport}>
      <table className={single ? 'single' : ''} aria-label="Daily logs">
        <thead>
          <tr>
            <th scope="col">Day</th>
            {dates.map((d) => (
              <th
                key={d}
                scope="col"
                data-selected={d === date || undefined}
                aria-current={d === now ? 'date' : undefined}
              >
                {pretty(d, { weekday: 'short' })}
                <b>{pretty(d)}</b>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="log-days">
            <th scope="row">
              <ListChecks size={17} />
              Entries
            </th>
            {dates.map((d) => (
              <DayEntries key={`${d}:${show}`} {...props} date={d} />
            ))}
          </tr>
          {reflectionKinds.map((kind) => {
            const Icon = icons[kind]
            return (
              <tr key={kind}>
                <th scope="row">
                  <Icon size={17} />
                  {kind}s
                </th>
                {dates.map((d) => {
                  const logged = !!data.reflections[d]?.[kind]
                  const label = `${logged ? 'Logged' : 'Log'} ${kind}`
                  return (
                    <td key={d}>
                      <button
                        disabled={busy}
                        className={`reflect${logged ? ' logged' : ''}`}
                        aria-label={`${label} on ${d}`}
                        onClick={() => reflect({ date: d, kind })}
                      >
                        {logged ? <Check size={15} /> : <NotebookPen size={14} />}
                        <span>{label}</span>
                      </button>
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function DailyLogs(props: LogProps) {
  const { date, period, setDate } = props
  const [open, expand] = useState(true)
  const [show, setShow] = useState(false)
  const [offset, move] = useState(0)
  useEffect(() => move(0), [date, period])
  const browseWeeks = period === 'Month' || period === 'Year'
  const anchor = browseWeeks ? shift(date, offset) : date
  const unit = period === 'Day' ? 'Day' : 'Week'
  function step(direction: number) {
    const days = direction * (unit === 'Day' ? 1 : 7)
    if (browseWeeks) move(offset + days)
    else setDate(shift(date, days))
  }
  return (
    <section className="card daily-logs">
      <div className="row wrap">
        <h2>
          <button className="inline" aria-expanded={open} onClick={() => expand(!open)}>
            {open ? <ChevronDown size={18} /> : <ChevronRight size={18} />} Daily logs
          </button>
        </h2>
        {open && (
          <>
            <div className="inline log-nav">
              <button aria-label={`Previous log ${unit.toLowerCase()}`} onClick={() => step(-1)}>
                <ChevronLeft size={16} />
              </button>
              <b>{periodName(anchor, unit)}</b>
              <button aria-label={`Next log ${unit.toLowerCase()}`} onClick={() => step(1)}>
                <ChevronRight size={16} />
              </button>
            </div>
            <label className="inline">
              <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
              Show completed
            </label>
          </>
        )}
      </div>
      {open && <LogTable {...props} date={anchor} show={show} />}
    </section>
  )
}
