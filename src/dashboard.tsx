import { useState, type CSSProperties, type ReactNode } from 'react'
import {
  Wallet,
  Lightbulb,
  HeartPulse,
  BriefcaseBusiness,
  GraduationCap,
  ArrowUpRight,
  Check,
  ChevronRight,
  ListChecks,
  Target,
  ChartNoAxesCombined,
  CircleDollarSign,
  Pencil,
  Search,
  CheckCheck,
} from 'lucide-react'
import {
  actionable,
  areas,
  isBillReminder,
  kindLabels,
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
  total,
  units,
  type Data,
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
}
export const labels = {
  Finance: 'Finance & investing',
  Business: 'Business',
  Health: 'Health & fitness',
  Professional: 'Professional',
  Academic: 'Academic',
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
export function Habits({ data, date, change, edit }: Actions) {
  const week = range(date, 'Week')
  const dates = Array.from({ length: 7 }, (_, i) => shift(week.start, i))
  const habits = data.rows.filter((r) => !r.archived && dates.some((d) => scheduled(r, d)))
  return (
    <Card
      title="Weekly habits"
      action={
        <small>
          {pretty(week.start)} – {pretty(week.end)}
        </small>
      }
    >
      <div className="habits">
        <b />
        {dates.map((d) => (
          <small key={d}>{pretty(d, { weekday: 'narrow' })}</small>
        ))}
        {habits.map((r) => (
          <div key={r.id} className="contents">
            <button className="truncate" onClick={() => edit(r)}>
              {r.title}
            </button>
            {dates.map((d) => (
              <button
                key={d}
                aria-label={`${r.title} ${d}`}
                disabled={!scheduled(r, d)}
                aria-pressed={r.checks.includes(d)}
                className="check"
                onClick={() =>
                  change({
                    ...r,
                    checks: r.checks.includes(d) ? r.checks.filter((s) => s !== d) : [...r.checks, d],
                  })
                }
              >
                {r.checks.includes(d) && <Check size={13} />}
              </button>
            ))}
          </div>
        ))}
      </div>
      {!habits.length && <p>No habits scheduled for this week.</p>}
    </Card>
  )
}
export function Records({
  rows,
  edit,
  change,
  compact = false,
}: { rows: Entry[]; compact?: boolean } & Pick<Actions, 'edit' | 'change'>) {
  const [query, search] = useState('')
  const [filter, setFilter] = useState('')
  const [limit, setLimit] = useState(30)
  const list = compact
    ? rows
    : rows.filter(
        (r) =>
          (!filter || filter === r.kind) &&
          [r.title, r.category, r.notes, r.area, r.date, kindLabels[r.kind] ?? r.kind]
            .join(' ')
            .toLowerCase()
            .includes(query.toLowerCase()),
      )
  return (
    <>
      {!compact && (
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
          <small>{list.length} entries</small>
        </div>
      )}
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>{compact ? 'Task' : 'Entry'}</th>
              {!compact && <th>Type</th>}
              <th>Date</th>
              <th>{compact ? 'Priority' : 'Value / status'}</th>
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
                  {!compact && <td>{kindLabels[r.kind] ?? r.kind}</td>}
                  <td>
                    {pretty(r.date)}
                    {r.date.slice(0, 4) !== '2027' && ` ${r.date.slice(0, 4)}`}
                    <small>
                      {r.time}
                      {r.calendar && ` · Calendar (${r.calendar.duration} min)`}
                    </small>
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
      {!list.length && (
        <p>
          {compact
            ? 'No open tasks in this period.'
            : 'No matching records. Add an entry or adjust your filters.'}
        </p>
      )}
      {list.length > limit && (
        <button className="link" onClick={() => setLimit(limit + 30)}>
          Show more
        </button>
      )}
    </>
  )
}
export function Dashboard(props: Actions) {
  const { data, date, period, go } = props
  const { income, expense, goals, tasks, done, reserve, span } = stats(data.rows, date, period)
  const funded = ratio(reserve, data.reserveTarget)
  const cash = income - expense
  const open = tasks.filter((r) => !r.done).sort((a, b) => a.date.localeCompare(b.date))
  const saved = total(
    data.rows.filter((r) => r.date < span.start),
    'Reserve',
  )
  return (
    <>
      <div className="summaries">
        <button className="reserve" onClick={() => go('Finance')}>
          <div>
            <span className="inline">
              <Wallet size={17} /> Emergency reserve
            </span>
            <strong>{rupees(reserve)}</strong>
            <small>
              {data.reserveTarget ? `of ${rupees(data.reserveTarget)} target` : 'No target set'}
            </small>
            <span className="foot">
              {reserve >= saved ? '+' : ''}
              {rupees(reserve - saved)} this {period.toLowerCase()}
            </span>
          </div>
          <div className="ring" style={{ '--pct': funded + '%' } as CSSProperties}>
            <b>{data.reserveTarget ? `${funded}%` : '—'}</b>
          </div>
        </button>
        <button className="summary Finance" onClick={() => go('Finance')}>
          <span className="inline">
            <CircleDollarSign />
            Net cash flow
          </span>
          <strong>{rupees(cash)}</strong>
          <small>
            {income ? `${Math.round((cash / income) * 100)}% of income` : 'Income less expenses'}
          </small>
          <span className="foot">
            <ChartNoAxesCombined size={16} /> View finances <ArrowUpRight size={14} />
          </span>
        </button>
        <button className="summary Academic" onClick={() => go('Planner')}>
          <span className="inline">
            <ListChecks />
            Tasks done
          </span>
          <strong>
            {done} <em>/ {tasks.length}</em>
          </strong>
          <small>{open.length} remaining</small>
          <progress max="100" value={ratio(done, tasks.length)} />
        </button>
        <button className="summary Business" onClick={() => go('Planner')}>
          <span className="inline">
            <Target />
            Active goals
          </span>
          <strong>{goals.length}</strong>
          <small>{goalProgress(goals)}% average progress</small>
          <progress max="100" value={goalProgress(goals)} />
        </button>
      </div>
      <div className="widgets">
        {data.layout.map((w) => {
          if (w === 'Cash flow') return <CashFlow key={w} {...props} />
          if (w === 'Weekly habits') return <Habits key={w} {...props} />
          if (w === 'Priorities')
            return (
              <Card
                key={w}
                title="Open priorities"
                action={
                  <button className="link" onClick={() => go('Planner')}>
                    Planner <ChevronRight size={15} />
                  </button>
                }
              >
                <Records {...props} rows={open.slice(0, 5)} compact />
              </Card>
            )
          return (
            <Card
              key={w}
              title={w}
              action={
                <span className="tag">
                  <CheckCheck size={14} /> All active
                </span>
              }
            >
              <div className="balances">
                {areas.map((area) => {
                  const list = goals.filter((r) => r.area === area)
                  const pct = goalProgress(list)
                  return (
                    <button key={area} className={'balance ' + area} onClick={() => go(area)}>
                      <Badge area={area} />
                      <div>
                        <div className="row">
                          {labels[area]}
                          <b>{list.length ? pct + '%' : '—'}</b>
                        </div>
                        <progress max="100" value={pct} />
                      </div>
                    </button>
                  )
                })}
              </div>
            </Card>
          )
        })}
      </div>
    </>
  )
}
