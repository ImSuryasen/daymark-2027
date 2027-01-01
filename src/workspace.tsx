import { useState } from 'react'
import {
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  CircleCheck,
  Download,
  HeartPulse,
  MessageCircle,
  NotebookPen,
  Plus,
  Send,
  Target,
} from 'lucide-react'
import {
  Agenda,
  Badge,
  Card,
  Focus,
  Goals,
  Habits,
  RecordPanel,
  Sections,
  Tiles,
  homeSections,
  type Interactive,
} from './dashboard'
import { AreaView } from './area-view'
import { Finance } from './finance'
import { DailyLogs, type LogActions } from './daily-logs'
import { ReportDownloads } from './report-downloads'
import {
  areas,
  agenda,
  habitProgress,
  chatReply,
  entry,
  inRange,
  periodName,
  pretty,
  rupees,
  ratio,
  reviewNotes,
  stats,
  studyHours,
  total,
  type Area,
  type Data,
  type Entry,
  type Kind,
} from './model'
import { advise, download, explain } from './storage'

export type Props = Interactive & {
  save: (data: Data) => Promise<boolean>
  live: boolean
}

const plannerSections = [
  ...homeSections.slice(0, 4),
  ['Reviews', NotebookPen] as const,
  ...homeSections.slice(4),
]
export function Planner(props: Props & LogActions) {
  const { date, period, data, add } = props
  const [filter, set] = useState<Area | 'All'>('All')
  const [view, setView] = useState('Summary')
  const [agendaFilter, setAgendaFilter] = useState<'Open' | 'Done' | 'All'>('Open')
  const [recordGroup, setRecordGroup] = useState<'Study' | 'Workout' | null>(null)
  function select(next: string) {
    setView(next)
    setRecordGroup(null)
    setAgendaFilter('Open')
  }
  function showActivity(group: 'Study' | 'Workout') {
    setRecordGroup(group)
    setView('Records')
  }
  const rows = data.rows.filter((r) => filter === 'All' || r.area === filter)
  const records = recordGroup
    ? rows.filter((r) => r.kind === recordGroup || (recordGroup === 'Study' && r.kind === 'Revision'))
    : rows
  const { current, goals, expense } = stats(rows, date, period)
  const { current: tasks, done } = agenda(rows, date, period)
  const reflections = current.filter((r) => ['Plan', 'Review'].includes(r.kind) && r.period === period)
  const { expected, checked } = habitProgress(rows, date, period)
  const area = filter === 'All' ? 'Professional' : filter
  const addTask = () => add({ area, kind: 'Task', date, title: '' })
  const summary = `${done}/${tasks.length} tasks · ${checked}/${expected} habit checks · ${rupees(expense)} spent · ${total(current, 'Workout')} active min · ${studyHours(current)} study hours`
  function create(kind: 'Plan' | 'Review') {
    add({
      kind,
      area,
      date,
      period,
      title: `${periodName(date, period)} · ${kind}`,
      ...(kind === 'Plan'
        ? { notes: 'Top priorities:\n\nTime blocks:\n\nWhat can wait?' }
        : reviewNotes(summary)),
    })
  }
  const notes = (
    <Card title="Plans & reviews" action={<span className="tag">{period}</span>}>
      {!reflections.length && <p>No {period.toLowerCase()} plans or reviews yet.</p>}
      {reflections.map((r) => (
        <button className="note row" key={r.id} onClick={() => props.edit(r)}>
          <span>
            {r.title}
            <small>
              {r.area}
              {r.kind === 'Review' ? ` · ${r.amount}/5` : ''}
            </small>
          </span>
          <ChevronRight size={15} />
        </button>
      ))}
    </Card>
  )
  const habits = (
    <Habits {...props} data={{ ...data, rows }} canAdd={filter === 'All' || filter === 'Health'} />
  )
  const progress = (
    <Card title="Tasks by area" action={<span className="tag">{period}</span>}>
      <div className="balances">
        {areas
          .filter((a) => filter === 'All' || filter === a)
          .map((a) => {
            const list = tasks.filter((r) => r.area === a)
            const completed = list.filter((r) => r.done).length
            return (
              <button
                className={`balance ${a}`}
                key={a}
                onClick={() => {
                  set(a)
                  select('Agenda')
                  setAgendaFilter('All')
                }}
              >
                <Badge area={a} />
                <div>
                  <div className="row">
                    <b>{a}</b>
                    <small>
                      {completed} / {list.length}
                    </small>
                  </div>
                  <progress aria-label={`${a} tasks`} value={ratio(completed, list.length)} max={100} />
                </div>
              </button>
            )
          })}
      </div>
    </Card>
  )
  return (
    <div className="space stack">
      <Sections name="Planner" items={plannerSections} selected={view} select={select} />
      <div className="row wrap fin-actions">
        <select
          aria-label="Planner area"
          value={filter}
          onChange={(e) => set(e.target.value as Area | 'All')}
        >
          <option value="All">All areas</option>
          {areas.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <div className="inline wrap">
          <button className="secondary" onClick={addTask}>
            <Plus size={14} /> Task
          </button>
          <button className="secondary" onClick={() => create('Plan')}>
            <CalendarDays size={14} /> {period} plan
          </button>
          <button className="primary" onClick={() => create('Review')}>
            Write review
          </button>
        </div>
      </div>
      {view === 'Summary' && (
        <>
          <DailyLogs {...props} rows={rows} area={area} />
          <div className="widgets panel-pair">
            <Focus {...props} rows={rows} view={() => select('Agenda')} />
            {habits}
          </div>
          <Tiles
            items={[
              [
                'Tasks done',
                `${done} / ${tasks.length}`,
                CircleCheck,
                () => {
                  select('Agenda')
                  setAgendaFilter('Done')
                },
              ],
              ['Habit checks', `${checked} / ${expected}`, Target, () => select('Habits')],
              ['Study hours', studyHours(current), BookOpen, () => showActivity('Study')],
              ['Workout minutes', total(current, 'Workout'), HeartPulse, () => showActivity('Workout')],
            ]}
          />
          <div className="widgets panel-pair">
            {progress}
            {notes}
          </div>
        </>
      )}
      {view === 'Agenda' && (
        <>
          <Agenda {...props} rows={rows} initialFilter={agendaFilter} />
          {notes}
        </>
      )}
      {view === 'Habits' && (
        <>
          {habits}
          <RecordPanel
            {...props}
            key={filter}
            title="Routines"
            rows={rows.filter((r) => r.kind === 'Habit')}
          />
        </>
      )}
      {view === 'Goals' && (
        <>
          <Goals
            edit={props.edit}
            goals={goals}
            action={
              <button className="link" onClick={() => add({ area, date, kind: 'Goal', title: '' })}>
                + Goal
              </button>
            }
          />
          {rows.some((r) => r.kind === 'Goal' && r.archived) && (
            <RecordPanel
              {...props}
              title="Archived goals"
              rows={rows.filter((r) => r.kind === 'Goal' && r.archived)}
            />
          )}
        </>
      )}
      {view === 'Reviews' && (
        <>
          <div className="widgets panel-pair">
            {notes}
            {progress}
          </div>
          <RecordPanel
            {...props}
            key={filter}
            title="Review history"
            rows={rows.filter((r) => r.kind === 'Plan' || r.kind === 'Review')}
          />
        </>
      )}
      {view === 'Records' && (
        <>
          {recordGroup && (
            <button className="link" onClick={() => setRecordGroup(null)}>
              Show all records
            </button>
          )}
          <RecordPanel
            key={`${filter}-${recordGroup}`}
            {...props}
            title={recordGroup ?? 'Records'}
            rows={records}
            reports={(matches, filtered) => (
              <ReportDownloads
                data={data}
                date={date}
                period={period}
                area={filter}
                rows={records.filter(matches)}
                filtered={filtered || !!recordGroup}
              />
            )}
          />
        </>
      )}
    </div>
  )
}
function Assistant({
  area,
  project,
  context,
  data,
  save,
  live,
  busy,
  date,
}: Props & { area: Area; project: string; context: Entry[] }) {
  const [q, set] = useState('')
  const [error, report] = useState('')
  const [pending, wait] = useState(false)
  const [todo, setTodo] = useState(true)
  const history = data.chats.filter((c) => c.area === area && (c.project ?? '') === project)
  return (
    <Card title={`${area} assistant`} action={<MessageCircle size={18} />}>
      <p>
        {live
          ? `Your AI provider receives your question, ${context.length} records with notes and up to four recent chats. Only approved tasks are saved.`
          : 'Sign in and configure the assistant function to send questions.'}
      </p>
      {history.some((c) => c.tasks.length > 0) && (
        <label className="inline">
          <input type="checkbox" checked={todo} onChange={(e) => setTodo(e.target.checked)} /> Add
          approved tasks to Microsoft To Do
        </label>
      )}
      {history.map((c, i) => (
        <article key={i}>
          <b>{c.question}</b>
          <p className="answer">{c.answer}</p>
          {c.tasks.map((task, n) => (
            <button
              key={n}
              disabled={busy}
              className="secondary"
              onClick={() => {
                const chats = data.chats.map((h) =>
                  h === c ? { ...h, tasks: h.tasks.filter((t) => t !== task) } : h,
                )
                void save({
                  ...data,
                  chats,
                  rows: [
                    ...data.rows,
                    entry({
                      ...task,
                      kind: 'Task',
                      area,
                      project: project || undefined,
                      todo,
                      dirty: todo,
                    }),
                  ],
                })
              }}
            >
              <Check size={14} /> Approve · {task.title} · {pretty(task.date)}
            </button>
          ))}
        </article>
      ))}
      <form
        className="inline"
        onSubmit={async (e) => {
          e.preventDefault()
          wait(true)
          report('')
          try {
            const reply = chatReply.parse(
              await advise(`Planning date: ${date}. ${q}`, area, context, history),
            )
            if (
              await save({ ...data, chats: [...data.chats, { area, project, question: q, ...reply }] })
            )
              set('')
          } catch (e) {
            report(explain(e))
          } finally {
            wait(false)
          }
        }}
      >
        <input
          required
          maxLength={2000}
          disabled={!live || pending}
          value={q}
          onChange={(e) => set(e.target.value)}
          placeholder={
            area === 'Health'
              ? 'Use my meal logs to suggest next week’s meals…'
              : 'Ask for an action plan…'
          }
        />
        <button className="primary" disabled={!live || pending || busy}>
          <Send size={15} />
          {pending ? 'Waiting…' : 'Send'}
        </button>
      </form>
      {error && <p className="error">{error}</p>}
    </Card>
  )
}
export function Channel(props: Props & { area: Area; project: string; select: (id: string) => void }) {
  const { data, area, project, select, date, period, add } = props
  const [all, toggle] = useState(false)
  const [chat, open] = useState(false)
  const rows = data.rows.filter((r) => r.area === area)
  const scoped =
    area === 'Business'
      ? rows.filter((r) => (r.kind === 'Idea' ? r.id === project : (r.project ?? '') === project))
      : rows
  const { span } = stats(scoped, date, period)
  const persistent = ['Goal', 'Budget', 'Account', 'Holding', 'Habit', 'Card', 'Idea', 'Course']
  const list = scoped
    .filter((r) => all || persistent.includes(r.kind) || inRange(r.date, span))
    .sort((a, b) => b.date.localeCompare(a.date))
  const assistant = (
    <button className="link" onClick={() => open(!chat)}>
      <MessageCircle size={16} />
      {chat ? 'Close assistant' : 'Ask assistant'}
    </button>
  )
  if (area === 'Finance')
    return (
      <Finance {...props} assistant={assistant}>
        {chat && <Assistant {...props} context={list} />}
      </Finance>
    )
  const quick = (kind: Kind) =>
    add({ area, kind, project: kind === 'Idea' ? undefined : project || undefined, date, title: '' })
  function exportArea() {
    download(
      `${area}.json`,
      JSON.stringify(
        {
          version: 1,
          rows: scoped,
          chats: data.chats.filter((c) => c.area === area && (c.project ?? '') === project),
        },
        null,
        2,
      ),
    )
  }
  return (
    <div className={`space stack ${area}`}>
      {area === 'Business' && (
        <div className="inline wrap ideas">
          <select
            aria-label="Business workspace"
            value={project}
            onChange={(e) => {
              select(e.target.value)
              toggle(false)
            }}
          >
            <option value="">General</option>
            {rows
              .filter((r) => r.kind === 'Idea')
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
          </select>
          <button className="link" onClick={() => quick('Idea')}>
            <Plus size={15} /> Idea
          </button>
        </div>
      )}
      <AreaView
        key={project}
        {...props}
        area={area}
        scoped={scoped}
        list={list}
        quick={quick}
        all={all}
        toggle={toggle}
        tools={
          <>
            {assistant}
            <button
              className="secondary"
              aria-label={`Export ${area}`}
              title="Export JSON"
              onClick={exportArea}
            >
              <Download size={15} />
            </button>
          </>
        }
      >
        {chat && <Assistant {...props} context={list} />}
      </AreaView>
    </div>
  )
}
