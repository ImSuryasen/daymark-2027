import { useState, type CSSProperties, type ReactNode } from 'react'
import {
  Wallet,
  Lightbulb,
  HeartPulse,
  BriefcaseBusiness,
  GraduationCap,
  UserRound,
  ArrowUpRight,
  Check,
  ChevronRight,
  ListChecks,
  Target,
  CalendarCheck,
  CircleCheck,
  LayoutGrid,
  ListFilter,
  Plus,
  type LucideIcon,
  Pencil,
  Search,
} from 'lucide-react'
import {
  actionable,
  agenda,
  agendaDate,
  areas,
  freeTimeMinutes,
  habitProgress,
  inRange,
  isBillReminder,
  kindLabels,
  options,
  overviewLayout,
  goalProgress,
  pretty,
  range,
  ratio,
  reservePlan,
  rupees,
  scheduled,
  series,
  shift,
  stats,
  studyHours,
  today,
  toggleHabit,
  total,
  units,
  type Data,
  type Draft,
  type Entry,
  type Area,
  type Period,
} from './model'

export const icons = {
  Finance: Wallet,
  Business: Lightbulb,
  Health: HeartPulse,
  Professional: BriefcaseBusiness,
  Academic: GraduationCap,
  Personal: UserRound,
}
export const labels = {
  Finance: 'Finance & investing',
  Business: 'Business',
  Health: 'Health & fitness',
  Professional: 'Professional',
  Academic: 'Academic',
  Personal: 'Personal',
}
export function Badge({ area }: { area: Area }) {
  const Icon = icons[area]
  return (
    <span className={`badge ${area}`}>
      <Icon size={18} />
    </span>
  )
}
export type Actions = {
  data: Data
  date: string
  period: Period
  edit: (r: Entry) => void
  change: (r: Entry) => void
  go: (area: Area | 'Planner') => void
}
export function Card({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="card">
      <div className="row">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}
export function CashFlow({
  data,
  date,
  period,
  initialMetric = '',
}: Actions & { initialMetric?: string }) {
  const [metric, setMetric] = useState(initialMetric)
  const [hover, setHover] = useState<number>()
  if (
    !data.rows.some(
      (r) => r.area === 'Finance' && ['Income', 'Expense', 'Refund', 'Reserve'].includes(r.kind),
    )
  ) {
    return (
      <Card title={metric === 'Reserve' ? 'Reserve history' : 'Cash flow'}>
        <p>
          {metric === 'Reserve'
            ? 'No reserve activity yet.'
            : 'Log income or spending to see your cash flow.'}
        </p>
      </Card>
    )
  }
  const activity = series(data.rows, date, period)
  const projection = reservePlan(data, date)
  const selected =
    metric ||
    (!activity.some((p) => p.income || p.expense) && projection.some((p) => p.target)
      ? 'Reserve'
      : 'Comparison')
  const net = selected === 'Net',
    reserve = selected === 'Reserve'
  const points = reserve
    ? projection.map((p) => ({ label: p.label, income: p.balance, expense: p.target }))
    : activity
  const values = points.map((p) => (net ? p.income - p.expense : p.income))
  const low = Math.min(0, ...values, ...(net ? [] : points.map((p) => p.expense)))
  const high = Math.max(1, ...values, ...(net ? [] : points.map((p) => p.expense)))
  const step = Math.pow(10, Math.floor(Math.log10((high - low) / 4)))
  const min = Math.floor(low / step) * step
  const tick = Math.ceil((high - min) / 4 / step) * step
  const x = (i: number) => (points.length === 1 ? 300 : (i * 600) / (points.length - 1))
  const y = (n: number) => 200 - ((n - min) * 50) / tick
  const path = (values: number[]) =>
    values
      .map((v, i) => {
        if (!i) return `M0 ${y(v)}`
        const mid = (x(i - 1) + x(i)) / 2
        return `C${mid} ${y(values[i - 1]!)} ${mid} ${y(v)} ${x(i)} ${y(v)}`
      })
      .join(' ') + (points.length === 1 ? ' H600' : '')
  const point = hover === undefined ? undefined : points[hover]
  return (
    <Card
      title={reserve ? `Reserve · ${date.slice(0, 4)}` : 'Cash flow'}
      action={
        <select aria-label="Chart metric" value={selected} onChange={(e) => setMetric(e.target.value)}>
          <option>Comparison</option>
          <option>Net</option>
          <option>Reserve</option>
        </select>
      }
    >
      <div className="legend">
        <span>{reserve ? 'Logged balance' : net ? 'Income less expenses' : 'Income'}</span>
        {!net && <span>{reserve ? 'Monthly target' : 'Expenses'}</span>}
      </div>
      <div className="plot" onPointerLeave={() => setHover(undefined)}>
        {[0, 1, 2, 3, 4].map((n) => (
          <div className="gridline" key={n} style={{ bottom: `${n * 25}%` }}>
            <small>
              {new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(
                min + n * tick,
              )}
            </small>
          </div>
        ))}
        <svg
          viewBox="0 0 600 200"
          preserveAspectRatio="none"
          aria-label={reserve ? 'Annual reserve funding in INR' : 'Cash flow trend in INR'}
        >
          <defs>
            <linearGradient id="fill" x2="0" y2="1">
              <stop stopColor="#15a882" stopOpacity=".22" />
              <stop offset="1" stopColor="#15a882" stopOpacity=".01" />
            </linearGradient>
          </defs>
          <path d={path(values) + ' L600 200 H0 Z'} fill="url(#fill)" />
          <path d={path(values)} stroke="#098767" />
          {!net && <path d={path(points.map((p) => p.expense))} stroke="#eb9750" />}
        </svg>
        {points.map((p, i) => (
          <button
            key={i}
            style={{ left: `${x(i) / 6}%`, width: `${95 / points.length}%` }}
            aria-label={
              reserve
                ? `${p.label}: ${rupees(p.income)} logged, ${rupees(p.expense)} target`
                : `${p.label}: ${rupees(p.income)} in, ${rupees(p.expense)} out`
            }
            onFocus={() => setHover(i)}
            onBlur={() => setHover(undefined)}
            onPointerEnter={() => setHover(i)}
          >
            {(points.length < 15 || i % 5 === 0) && <small>{p.label}</small>}
            {points.length < 15 && (
              <>
                <i style={{ top: `${y(values[i]!) / 2}%` }} />
                {!net && <i className="orange" style={{ top: `${y(p.expense) / 2}%` }} />}
              </>
            )}
          </button>
        ))}
        {point && (
          <div className="tooltip" style={{ left: `${Math.min(70, x(hover!) / 6)}%` }}>
            {point.label} · {rupees(net ? point.income - point.expense : point.income)}
            {!net && ` / ${rupees(point.expense)}`}
          </div>
        )}
      </div>
    </Card>
  )
}
export type Interactive = Actions & { add: (draft: Draft) => void; busy: boolean }
export type Section = readonly [string, LucideIcon]
export function Sections({
  name,
  items,
  selected,
  select,
}: {
  name: string
  items: readonly Section[]
  selected: string
  select: (name: string) => void
}) {
  return (
    <nav className="money-nav sections" aria-label={`${name} sections`}>
      {items.map(([title, Icon]) => (
        <button key={title} aria-pressed={title === selected} onClick={() => select(title)}>
          <Icon size={16} />
          {title}
        </button>
      ))}
    </nav>
  )
}
export type Tile = [string, string | number, LucideIcon, () => void]
export function Tiles({ items }: { items: Tile[] }) {
  return (
    <div className="flow-cards">
      {items.map(([label, value, Icon, click], i) => (
        <button key={label} onClick={click}>
          <span className={`fin-icon ${['in', 'move', 'out', 'saved'][i]}`}>
            <Icon size={18} />
          </span>
          <small>{label}</small>
          <strong>{value}</strong>
          <ArrowUpRight size={15} />
        </button>
      ))}
    </div>
  )
}
export function ProgressRing({ done, count }: { done: number; count: number }) {
  const pct = ratio(done, count)
  return (
    <div className="ring" style={{ '--pct': pct + '%' } as CSSProperties}>
      <b>{count ? `${pct}%` : '—'}</b>
    </div>
  )
}
export function Habits({
  data,
  date,
  change,
  edit,
  add,
  busy,
  habitArea = 'Health',
}: Interactive & { habitArea?: Area }) {
  const week = range(date, 'Week')
  const dates = Array.from({ length: 7 }, (_, i) => shift(week.start, i))
  const habits = data.rows.filter((r) => !r.archived && dates.some((d) => scheduled(r, d)))
  const { checked, expected } = habitProgress(habits, date, 'Week')
  return (
    <Card
      title="Weekly habits"
      action={
        options(habitArea).includes('Habit') && (
          <button
            disabled={busy}
            className="link"
            onClick={() => add({ area: habitArea, kind: 'Habit', date, title: '' })}
          >
            <Plus size={15} /> Habit
          </button>
        )
      }
    >
      <div className="row habit-total">
        <small>
          {pretty(week.start)} – {pretty(week.end)}
        </small>
        {expected > 0 && (
          <b>
            {checked} / {expected} checks
          </b>
        )}
      </div>
      <progress aria-label="Weekly habit progress" value={checked} max={expected || 1} />
      <div className="habits">
        <b />
        {dates.map((d) => (
          <small key={d} className={d === today() ? 'today' : ''}>
            {pretty(d, { weekday: 'narrow' })}
            <b>{Number(d.slice(-2))}</b>
          </small>
        ))}
        {habits.map((r) => (
          <div key={r.id} className="contents">
            <button title={r.title} className="truncate" onClick={() => edit(r)}>
              {r.title}
            </button>
            {dates.map((d) => (
              <button
                key={d}
                aria-label={`${r.title} ${d}`}
                disabled={busy || !scheduled(r, d)}
                aria-pressed={r.checks.includes(d)}
                className="check"
                onClick={() => change(toggleHabit(r, d))}
              >
                {r.checks.includes(d) && <Check size={13} />}
              </button>
            ))}
          </div>
        ))}
      </div>
      {!habits.length && <p>No habits this week.</p>}
    </Card>
  )
}
type RecordOptions = {
  rows: Entry[]
  reports?: (matches: (row: Entry) => boolean, filtered: boolean) => ReactNode
}
export function Records({
  rows,
  edit,
  change,
  reports,
}: RecordOptions & Pick<Actions, 'edit' | 'change'>) {
  const [query, search] = useState('')
  const [filter, setFilter] = useState('')
  const [limit, setLimit] = useState(30)
  const matches = (r: Entry) =>
    (!filter || filter === r.kind) &&
    [r.title, r.category, r.notes, r.area, r.date, kindLabels[r.kind] ?? r.kind]
      .join(' ')
      .toLowerCase()
      .includes(query.toLowerCase())
  const list = rows.filter(matches)
  return (
    <>
      <div className="filters">
        <label className="search">
          <Search size={15} />
          <input placeholder="Search records" value={query} onChange={(e) => search(e.target.value)} />
        </label>
        <select aria-label="Filter by type" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All types</option>
          {Array.from(new Set(rows.map((r) => r.kind)))
            .sort()
            .map((k) => (
              <option key={k} value={k}>
                {kindLabels[k] ?? k}
              </option>
            ))}
        </select>
        <small>
          {list.length} {list.length === 1 ? 'entry' : 'entries'}
        </small>
      </div>
      {reports?.(matches, !!(filter || query))}
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Entry</th>
              <th>Type</th>
              <th>Date</th>
              <th>Value / status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.slice(0, limit).map((r) => {
              const task = actionable(r)
              return (
                <tr key={r.id}>
                  <td>
                    <div className="inline">
                      {task ? (
                        <button
                          className="check"
                          aria-label={`Complete ${r.title}`}
                          aria-pressed={r.done}
                          onClick={() => change({ ...r, done: !r.done })}
                        >
                          {r.done && <Check size={14} />}
                        </button>
                      ) : (
                        <Badge area={r.area} />
                      )}
                      <button className={'name ' + (r.done ? 'done' : '')} onClick={() => edit(r)}>
                        {r.title}
                        <small>
                          {r.area}
                          {r.category && ` · ${r.category}`}
                          {r.archived && ' · Archived'}
                        </small>
                      </button>
                    </div>
                  </td>
                  <td>{kindLabels[r.kind] ?? r.kind}</td>
                  <td>
                    <span>
                      {pretty(r.date)}
                      {r.date.slice(0, 4) !== '2027' && ` ${r.date.slice(0, 4)}`}
                    </span>
                    {r.time && (
                      <small>
                        {r.time}
                        {r.calendar && ` · Calendar (${r.calendar.duration} min)`}
                      </small>
                    )}
                    {r.dueDate && (
                      <small>
                        Due {pretty(r.dueDate, { day: 'numeric', month: 'short', year: 'numeric' })}
                      </small>
                    )}
                    {r.todo && (
                      <small>{r.remote && !r.dirty ? 'Microsoft To Do' : 'To Do pending'}</small>
                    )}
                  </td>
                  <td>
                    {isBillReminder(r.kind) && <small>{rupees(r.amount)}</small>}
                    {task ? (
                      <span className={'pill ' + r.priority}>{r.done ? 'Done' : r.priority}</span>
                    ) : units[r.kind]?.startsWith('₹') ? (
                      rupees(r.amount)
                    ) : r.kind === 'Goal' ? (
                      `${r.amount} / ${r.target}`
                    ) : units[r.kind] ? (
                      `${r.amount} ${units[r.kind]}`
                    ) : (
                      (r.period ?? '—')
                    )}
                  </td>
                  <td>
                    <button aria-label={`Edit ${r.title}`} onClick={() => edit(r)}>
                      <Pencil size={14} />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {!list.length && <p>{filter || query ? 'No matches.' : 'No entries yet.'}</p>}
      {list.length > limit && (
        <button className="link" onClick={() => setLimit(limit + 30)}>
          Show more
        </button>
      )}
    </>
  )
}
export function EntryList({
  rows,
  edit,
  change,
  busy,
  empty = 'No entries yet.',
}: Pick<Interactive, 'edit' | 'change' | 'busy'> & { rows: Entry[]; empty?: string }) {
  const now = today()
  return (
    <div className="entry-list">
      {!rows.length && <p>{empty}</p>}
      {rows.map((r) => {
        const task = actionable(r)
        const date = task ? agendaDate(r) : r.date
        const late = task && !r.done && r.dueDate && r.dueDate < now
        return (
          <div className="entry-line" key={r.id}>
            {task ? (
              <button
                className="check"
                disabled={busy}
                aria-label={`Complete ${r.title}`}
                aria-pressed={r.done}
                onClick={() => change({ ...r, done: !r.done })}
              >
                {r.done && <Check size={14} />}
              </button>
            ) : (
              <Badge area={r.area} />
            )}
            <button onClick={() => edit(r)} className="entry-open">
              <span>
                <b className={r.done ? 'done' : ''}>{r.title}</b>
                <small>
                  {r.area} · {kindLabels[r.kind] ?? r.kind}
                  {r.priority === 'High' ? ' · High' : ''}
                </small>
              </span>
              <span className={late ? 'late' : ''}>
                {late ? 'Overdue · ' : r.dueDate ? 'Due ' : ''}
                {date === now ? 'Today' : pretty(date)}
                <small>
                  {r.time ??
                    (units[r.kind]?.startsWith('₹')
                      ? rupees(r.amount)
                      : units[r.kind]
                        ? `${r.amount} ${units[r.kind]}`
                        : '')}
                </small>
              </span>
              <ChevronRight size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}

export function Focus({ rows, view, ...props }: Interactive & { rows: Entry[]; view: () => void }) {
  const { current, open, done, overdue } = agenda(rows, props.date, props.period)
  const now = today()
  return (
    <section className="wealth focus">
      <div className="row">
        <div>
          <span className="inline">
            <ListChecks size={18} /> Tasks & deadlines
          </span>
          <strong>{open.length} open</strong>
          <small>
            {done} done · {open.filter((r) => r.dueDate && r.dueDate < now).length} overdue
          </small>
        </div>
        <ProgressRing done={done} count={current.length + overdue.length} />
      </div>
      <EntryList
        rows={open.slice(0, 3)}
        {...props}
        empty={done ? 'All tasks complete.' : 'No tasks scheduled.'}
      />
      <div className="row">
        <button className="inline" onClick={view}>
          View agenda <ChevronRight size={15} />
        </button>
      </div>
    </section>
  )
}

export function Agenda({
  rows,
  initialFilter = 'Open',
  ...props
}: Interactive & { rows: Entry[]; initialFilter?: 'Open' | 'Done' | 'All' }) {
  const [filter, set] = useState<string>(initialFilter)
  const { current, overdue, open } = agenda(rows, props.date, props.period)
  const visible =
    filter === 'Open'
      ? open
      : filter === 'Done'
        ? current.filter((r) => r.done)
        : [...overdue, ...current]
  return (
    <Card
      title="Agenda"
      action={
        <div className="segmented">
          {['Open', 'Done', 'All'].map((f) => (
            <button key={f} aria-pressed={filter === f} onClick={() => set(f)}>
              {f}
            </button>
          ))}
        </div>
      }
    >
      <EntryList {...props} rows={visible} empty="No matching tasks." />
    </Card>
  )
}

export function Goals({
  goals,
  edit,
  action,
}: {
  goals: Entry[]
  edit: Actions['edit']
  action?: ReactNode
}) {
  return (
    <Card title="Goal progress" action={action}>
      <div className="balances">
        {goals.map((g) => (
          <button key={g.id} className={`balance ${g.area}`} onClick={() => edit(g)}>
            <Badge area={g.area} />
            <div>
              <div className="row">
                <span>{g.title}</span>
                <b>{ratio(g.amount, g.target ?? 0)}%</b>
              </div>
              <progress aria-label={g.title} max={g.target} value={g.amount} />
              <small>
                {g.amount} / {g.target} {g.category}
              </small>
            </div>
          </button>
        ))}
      </div>
      {!goals.length && <p>No active goals.</p>}
    </Card>
  )
}

export function RecordPanel({ rows, title, ...props }: Interactive & RecordOptions & { title: string }) {
  const [all, toggle] = useState(false)
  const span = range(props.date, props.period)
  const visible = rows
    .filter((r) => all || ['Goal', 'Habit', 'Idea', 'Course'].includes(r.kind) || inRange(r.date, span))
    .sort((a, b) => b.date.localeCompare(a.date))
  return (
    <Card
      title={title}
      action={
        <button className="link" aria-pressed={all} onClick={() => toggle(!all)}>
          {all ? 'Use period' : 'All dates'}
        </button>
      }
    >
      <Records key={`${props.date}:${props.period}:${all}`} {...props} rows={visible} />
    </Card>
  )
}

export const homeSections: Section[] = [
  ['Summary', LayoutGrid],
  ['Agenda', ListChecks],
  ['Habits', CalendarCheck],
  ['Goals', Target],
  ['Records', ListFilter],
]
export function Dashboard(props: Interactive) {
  const { data, date, period, go, add, edit } = props
  const [view, select] = useState('Summary')
  const { current, income, expense, goals, reserve } = stats(data.rows, date, period)
  const layout = overviewLayout(data)
  const actions =
    (kind: Draft['kind'], area: Area = 'Professional') =>
    () =>
      add({ kind, area, date, title: '' })
  const focus = <Focus {...props} rows={data.rows} view={() => select('Agenda')} />
  const habits = <Habits {...props} />
  const profiles: Record<Area, [string, string]> = {
    Finance: [rupees(income - expense), 'Net cash flow'],
    Business: [String(current.filter((r) => r.kind === 'Lead').length), 'Leads'],
    Health: [`${total(current, 'Workout')} min`, 'Activity'],
    Professional: [`${total(current, 'Practice')} min`, 'Practice'],
    Academic: [`${studyHours(current)} h`, 'Study'],
    Personal: [`${freeTimeMinutes(current)} min`, 'Free time'],
  }
  const panels: Record<Data['layout'][number], ReactNode> = {
    Priorities: focus,
    'Weekly habits': habits,
    'Cash flow': <CashFlow {...props} />,
    'Goal progress': (
      <Goals
        edit={edit}
        goals={goals.slice(0, 5)}
        action={
          <button className="link" onClick={() => select('Goals')}>
            All goals <ChevronRight size={14} />
          </button>
        }
      />
    ),
  }
  const panelRow = (names: Data['layout']) =>
    names.length > 0 && (
      <div className="widgets panel-pair">
        {names.map((name) => (
          <div className="contents" key={name}>
            {panels[name]}
          </div>
        ))}
      </div>
    )
  return (
    <div className="space stack">
      <Sections name="Overview" items={homeSections} selected={view} select={select} />
      <div className="row wrap fin-actions">
        <div className="inline wrap">
          <button className="secondary" onClick={actions('Task')}>
            <Plus size={14} />
            Task
          </button>
          <button className="secondary" onClick={actions('Goal')}>
            <Plus size={14} />
            Goal
          </button>
          {!layout.includes('Weekly habits') && view !== 'Habits' && (
            <button className="secondary" onClick={actions('Habit', 'Health')}>
              <Plus size={14} />
              Habit
            </button>
          )}
        </div>
        <button className="link" onClick={() => go('Planner')}>
          Planner <ChevronRight size={15} />
        </button>
      </div>
      {view === 'Summary' && (
        <>
          {panelRow(layout.slice(0, 2))}
          <div className="row wrap">
            <h2>Life areas</h2>
            <button className="link" onClick={goals.length ? () => select('Goals') : actions('Goal')}>
              <Target size={16} />
              {goals.length ? `${goalProgress(goals)}% goal progress` : 'Set a goal'}
            </button>
          </div>
          <div className="area-strip">
            {areas.map((area) => {
              const list = goals.filter((r) => r.area === area)
              return (
                <button key={area} className={`card ${area}`} onClick={() => go(area)}>
                  <span className="row">
                    <Badge area={area} />
                    <ArrowUpRight size={15} />
                  </span>
                  <b>{labels[area]}</b>
                  <strong>{profiles[area][0]}</strong>
                  <small>{profiles[area][1]}</small>
                  <progress max="100" value={goalProgress(list)} aria-label={`${area} goal progress`} />
                  <small>{list.length ? `${goalProgress(list)}% progress` : 'No goals'}</small>
                </button>
              )
            })}
          </div>
          <div className="row wrap overview-links">
            <button className="inline" onClick={() => go('Finance')}>
              <Wallet size={16} />
              Reserve {rupees(reserve)}
              {data.reserveTarget > 0 ? ` / ${rupees(data.reserveTarget)}` : ''}
            </button>
            <button className="inline" onClick={() => select('Goals')}>
              <CircleCheck size={16} />
              {goals.length} active goals
            </button>
          </div>
          {panelRow(layout.slice(2))}
        </>
      )}
      {view === 'Agenda' && <Agenda {...props} rows={data.rows} />}
      {view === 'Habits' && habits}
      {view === 'Goals' && (
        <Goals
          edit={edit}
          goals={goals}
          action={
            <button className="link" onClick={actions('Goal')}>
              + Goal
            </button>
          }
        />
      )}
      {view === 'Records' && <RecordPanel {...props} rows={data.rows} title="All areas" />}
    </div>
  )
}
