import { useState } from 'react'
import { Check, MessageCircle, Plus, Send } from 'lucide-react'
import { Card, Habits, Records, type Actions } from './dashboard'
import {
  areas,
  chatReply,
  entry,
  goalProgress,
  inRange,
  periodName,
  pretty,
  ratio,
  rupees,
  scheduled,
  shift,
  stats,
  total,
  type Area,
  type Data,
  type Draft,
  type Entry,
  type Kind,
} from './model'
import { advise, download, explain } from './storage'

type Props = Actions & {
  add: (d: Draft) => void
  save: (data: Data) => Promise<boolean>
  live: boolean
  busy: boolean
}

function Measures({ values }: { values: [string, string | number][] }) {
  return (
    <div className="measures">
      {values.map(([name, v]) => (
        <div key={name}>
          <small>{name}</small>
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  )
}
function Finance({ data, date, period, edit, save }: Props) {
  const { rows, reserveTarget } = data
  const { reserve, income, expense, current } = stats(rows, date, period)
  const budget = rows.filter((r) => r.kind === 'Budget')
  const pay = total(
    budget.filter((r) => r.category === 'Income'),
    'Budget',
  )
  const allocated = total(budget, 'Budget') - pay
  const holdings = rows.filter((r) => r.kind === 'Holding')
  const monthly = total(
    budget.filter((r) => r.category === 'Reserve'),
    'Budget',
  )
  const sip = total(
    budget.filter((r) => r.category === 'SIP'),
    'Budget',
  )
  const [target, set] = useState(reserveTarget)
  const gap = Math.max(0, reserveTarget - reserve)
  return (
    <>
      <Measures
        values={[
          ['Emergency reserve', rupees(reserve)],
          ['Still to fund', rupees(gap)],
          ['Income less spending', rupees(income - expense)],
          ['Card settlements', rupees(total(current, 'Settlement'))],
        ]}
      />
      <div className="widgets">
        <Card
          title="Monthly allocation"
          action={<span className="tag">{rupees(pay - allocated)} unassigned</span>}
        >
          <p>
            Monthly SIPs <b>{rupees(sip)}</b> · Emergency savings <b>{rupees(monthly)}</b>
          </p>
          <div className="allocations">
            {budget.map((r) => (
              <button key={r.id} onClick={() => edit(r)}>
                <span>{r.title}</span>
                <progress max={pay || 1} value={r.amount} />
                <b>{rupees(r.amount)}</b>
              </button>
            ))}
          </div>
          <p>
            Budgets are plans, not transactions. Log a purchase as Expense and its card payment as
            Settlement to avoid counting it twice.
          </p>
        </Card>
        <div className="stack">
          <Card title="Reserve first" action={<b>{ratio(reserve, reserveTarget)}%</b>}>
            <progress max={reserveTarget} value={Math.max(0, reserve)} />
            <p>
              {monthly
                ? `${Math.ceil(gap / monthly)} more monthly transfers at ${rupees(monthly)} or less.`
                : 'Set a monthly Reserve budget to forecast your timeline.'}
            </p>
            <form
              className="inline"
              onSubmit={(e) => {
                e.preventDefault()
                void save({ ...data, reserveTarget: target })
              }}
            >
              <label>
                Target (₹)
                <input
                  required
                  type="number"
                  min="1"
                  value={target}
                  onChange={(e) => set(Number(e.target.value))}
                />
              </label>
              <button className="secondary">Update</button>
            </form>
          </Card>
          <Card title="Portfolio snapshot">
            <p>
              Holding cost <b>{rupees(total(holdings, 'Holding'))}</b>
            </p>
            <p>
              Market value{' '}
              <b>
                {holdings.length && holdings.every((r) => r.target !== undefined)
                  ? rupees(holdings.reduce((s, r) => s + r.target!, 0))
                  : 'Awaiting valuations'}
              </b>
            </p>
            <p>
              Invested this period <b>{rupees(total(current, 'Investment'))}</b>
            </p>
            <small>Update holding snapshots separately from contribution logs.</small>
          </Card>
        </div>
      </div>
    </>
  )
}
export function Planner(props: Props) {
  const { date, period, data, add } = props
  const [filter, set] = useState<Area | 'All'>('All')
  const rows = data.rows.filter((r) => filter === 'All' || r.area === filter)
  const { span, current, done, tasks, goals, expense } = stats(rows, date, period)
  const reflections = current.filter((r) => ['Plan', 'Review'].includes(r.kind) && r.period === period)
  let expected = 0,
    checked = 0
  for (const r of rows.filter((r) => r.kind === 'Habit')) {
    for (let d = span.start; d <= span.end; d = shift(d, 1)) {
      if (scheduled(r, d)) {
        expected++
        if (r.checks.includes(d)) checked++
      }
    }
  }
  const summary = `${done}/${tasks.length} tasks · ${checked}/${expected} habit checks · ${rupees(expense)} spent · ${total(current, 'Workout')} active min · ${total(current, 'Study')} study hours`
  function create(kind: 'Plan' | 'Review') {
    add({
      kind,
      area: filter === 'All' ? 'Professional' : filter,
      date,
      period,
      title: `${periodName(date, period)} · ${kind}`,
      notes:
        kind === 'Plan'
          ? 'Top priorities:\n\nTime blocks:\n\nWhat can wait?'
          : `${summary}\n\nWhat worked?\n\nWhat got in the way?\n\nNext priority:`,
    })
  }
  return (
    <>
      <div className="row wrap">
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
        <div className="inline">
          <button className="secondary" onClick={() => create('Plan')}>
            + {period} plan
          </button>
          <button className="primary" onClick={() => create('Review')}>
            Write review
          </button>
        </div>
      </div>
      <Measures
        values={[
          ['Tasks done', `${done} / ${tasks.length}`],
          ['Habit checks', `${checked} / ${expected}`],
          ['Study hours', total(current, 'Study')],
          ['Workout minutes', total(current, 'Workout')],
        ]}
      />
      <div className="widgets">
        <Card title={`${period} in review`}>
          <p>{summary}</p>
          {areas
            .filter((a) => a === filter || filter === 'All')
            .map((a) => {
              const list = tasks.filter((t) => t.area === a)
              return (
                <div className="reviewline" key={a}>
                  <b>{a}</b>
                  <span>
                    {list.filter((t) => t.done).length} / {list.length} done
                  </span>
                  <small>{current.filter((r) => r.area === a).length} entries</small>
                </div>
              )
            })}
          {reflections.map((r) => (
            <button className="note" key={r.id} onClick={() => props.edit(r)}>
              <b>{r.title}</b>
              <small>{r.notes}</small>
            </button>
          ))}
        </Card>
        <Habits {...props} data={{ ...data, rows }} />
      </div>
      <Card title="Schedule & deadlines">
        <Records
          {...props}
          rows={[...tasks, ...current.filter((r) => r.kind === 'Plan')].sort((a, b) =>
            (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')),
          )}
        />
      </Card>
      <Card title="Goals & routines">
        <Records
          {...props}
          rows={[
            ...goals,
            ...rows.filter((r) => r.kind === 'Habit' || (r.kind === 'Goal' && r.archived)),
          ]}
        />
      </Card>
    </>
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
  const history = data.chats.filter((c) => c.area === area && (c.project ?? '') === project)
  return (
    <Card title={`${area} assistant`} action={<MessageCircle size={18} />}>
      <p>
        {live
          ? `Sending shares this question, the ${context.length} filtered records with notes and up to four previous exchanges from this workspace with your configured AI provider. Suggestions are not saved as tasks until approved.`
          : 'Sign in and configure the assistant function to send questions. Sample data stays in this tab.'}
      </p>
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
                    entry({ ...task, kind: 'Task', area, project: project || undefined, dirty: true }),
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
  const { current, goals, tasks, done, span } = stats(scoped, date, period)
  const persistent = ['Goal', 'Budget', 'Account', 'Holding', 'Habit', 'Card', 'Idea', 'Course']
  const list = scoped
    .filter((r) => all || persistent.includes(r.kind) || inRange(r.date, span))
    .sort((a, b) => b.date.localeCompare(a.date))
  const count = (k: Kind) => current.filter((r) => r.kind === k).length
  const value = (k: Kind) => total(current, k)
  const weights = scoped
    .filter((r) => r.kind === 'Weight' && r.date <= span.end)
    .sort((a, b) => a.date.localeCompare(b.date))
  const latest = weights.at(-1)
  const quick = (kind: Kind) =>
    add({ area, kind, project: kind === 'Idea' ? undefined : project || undefined, date, title: '' })
  const shortcuts: Record<Area, Kind[]> = {
    Finance: ['Reserve', 'Expense', 'Investment', 'Budget'],
    Business: ['Idea', 'Interview', 'Pilot', 'Customer'],
    Health: ['Meal', 'Workout', 'Weight', 'Sleep'],
    Academic: ['Study', 'Assignment', 'Exam'],
    Professional: ['Practice', 'Application', 'Publication'],
  }
  return (
    <>
      {area === 'Business' && (
        <div className="inline tabs">
          <button aria-pressed={!project} onClick={() => select('')}>
            General
          </button>
          {rows
            .filter((r) => r.kind === 'Idea')
            .map((r) => (
              <button key={r.id} aria-pressed={r.id === project} onClick={() => select(r.id)}>
                {r.title}
              </button>
            ))}
        </div>
      )}
      <div className="row wrap">
        <div className="inline wrap">
          {shortcuts[area].map((k) => (
            <button key={k} className="secondary" onClick={() => quick(k)}>
              <Plus size={14} />
              {k}
            </button>
          ))}
        </div>
        <button className="link" onClick={() => open(!chat)}>
          <MessageCircle size={16} />
          {chat ? 'Hide' : 'Ask'} assistant
        </button>
      </div>
      {chat && <Assistant key={project} {...props} context={list} />}
      {area === 'Finance' ? (
        <Finance {...props} />
      ) : (
        <Measures
          values={
            area === 'Health'
              ? [
                  ['Logged kcal', value('Meal')],
                  ['Workout min', value('Workout')],
                  ['Steps', value('Steps')],
                  [
                    'Sleep / log',
                    count('Sleep') ? `${(value('Sleep') / count('Sleep')).toFixed(1)} h` : '—',
                  ],
                ]
              : area === 'Business'
                ? [
                    ['Interviews', count('Interview')],
                    ['Pilots', count('Pilot')],
                    ['Customers', count('Customer')],
                    ['Revenue less cost', rupees(value('Revenue') - value('Cost'))],
                  ]
                : [
                    ['Goal progress', goalProgress(goals) + '%'],
                    ['Tasks done', `${done} / ${tasks.length}`],
                    ...((area === 'Academic'
                      ? [
                          ['Study hours', value('Study')],
                          ['Exams', count('Exam')],
                        ]
                      : [
                          ['Practice min', value('Practice')],
                          ['Applications', count('Application')],
                        ]) as [string, number][]),
                  ]
          }
        />
      )}
      {area === 'Health' && latest && (
        <Card title="Weight log" action={<b>{latest.amount} kg</b>}>
          <p>
            Last recorded {pretty(latest.date, { day: 'numeric', month: 'short', year: 'numeric' })}.{' '}
            {weights.length > 1
              ? `Change since first entry: ${Number((latest.amount - weights[0]!.amount).toFixed(2))} kg.`
              : 'Log a second measurement to see the change.'}
          </p>
          <div className="allocations">
            {weights.slice(-5).map((w) => (
              <button key={w.id} onClick={() => props.edit(w)}>
                <span>{pretty(w.date)}</span>
                <progress value={w.amount} max={Math.max(...weights.map((r) => r.amount), 1)} />
                <b>{w.amount} kg</b>
              </button>
            ))}
          </div>
        </Card>
      )}
      <Card
        title="Records"
        action={
          <div className="inline">
            <button
              className="link"
              onClick={() =>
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
            >
              Export
            </button>
            <button className="link" onClick={() => toggle(!all)}>
              {all ? 'Filter by period' : 'All dates'}
            </button>
          </div>
        }
      >
        <p>
          {all ? 'Showing every date.' : 'Period activity plus standing plans, goals and snapshots.'}
        </p>
        <Records key={project} {...props} rows={list} />
      </Card>
    </>
  )
}
