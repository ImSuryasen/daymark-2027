import { useState, type ReactNode } from 'react'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ArrowRight,
  ChartPie,
  ChevronRight,
  CreditCard,
  Download,
  ExternalLink,
  Landmark,
  ListChecks,
  Pencil,
  PiggyBank,
  Plus,
  ReceiptText,
  Search,
  ShieldCheck,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { Card, CashFlow, Records } from './dashboard'
import { ledger, money, references, runningBalances } from './ledger'
import {
  inRange,
  kindLabels as names,
  pretty,
  range,
  ratio,
  rupees,
  shift,
  stats,
  total,
  type Draft,
  type Entry,
  type Kind,
} from './model'
import type { Props } from './workspace'
import { download } from './storage'
import './finance.css'

const tabs = {
  Overview: ChartPie,
  Spending: ReceiptText,
  Income: ArrowDownLeft,
  'Accounts & cards': Wallet,
  Investments: TrendingUp,
  Emergency: ShieldCheck,
  Savings: PiggyBank,
  Budgets: Target,
  Planning: ListChecks,
}
type Tab = keyof typeof tabs
const shortcuts: Record<Tab, Kind[]> = {
  Overview: ['Expense', 'Income', 'Investment', 'Transfer'],
  Spending: ['Expense', 'Refund'],
  Income: ['Income'],
  'Accounts & cards': ['Account', 'Card', 'Transfer', 'Settlement'],
  Investments: ['Holding', 'Investment', 'Sale'],
  Emergency: ['Reserve'],
  Savings: ['Saving'],
  Budgets: ['Budget'],
  Planning: ['Bill', 'Subscription', 'Goal', 'Plan', 'Review', 'Task'],
}
const movements: Kind[] = [
  'Expense',
  'Refund',
  'Income',
  'Settlement',
  'Transfer',
  'Investment',
  'Sale',
  'Saving',
  'Reserve',
]
const colors = ['#148568', '#7188dc', '#efaa55', '#ad82ca', '#e47872', '#67b4c6']
const fullDate = (date: string) => pretty(date, { day: 'numeric', month: 'short', year: 'numeric' })
const category = (r: Entry) => r.category.trim() || 'Uncategorised'
type Part = [string, number]
function grouped(rows: Entry[], label = category) {
  const groups = new Map<string, number>()
  for (const r of rows) groups.set(label(r), money((groups.get(label(r)) ?? 0) + r.amount))
  return [...groups]
}

function Breakdown({ parts, caption }: { parts: Part[]; caption: string }) {
  const sorted = parts.filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
  const sum = sorted.reduce((n, p) => n + p[1], 0)
  const slices = sorted.slice(0, 6)
  if (sorted.length > 6)
    slices.splice(5, 1, ['Other groups', sorted.slice(5).reduce((n, p) => n + p[1], 0)])
  let offset = 0
  const stops = slices.map(([, amount], i) => {
    const start = offset
    offset += (amount / sum) * 100
    return `${colors[i]} ${start}% ${offset}%`
  })
  return (
    <div className="breakdown">
      <div
        className="donut"
        style={{ background: sum ? `conic-gradient(${stops.join(',')})` : undefined }}
      >
        <div>
          <small>{caption}</small>
          <b>{rupees(money(sum))}</b>
        </div>
      </div>
      <div className="keylist">
        {slices.map(([name, n], i) => (
          <div key={i}>
            <i style={{ background: colors[i] }} />
            <span>
              {name}
              <small>{rupees(n)}</small>
            </span>
            <b>{ratio(n, sum)}%</b>
          </div>
        ))}
        {!sum && <small>No positive amounts to chart yet.</small>}
      </div>
    </div>
  )
}

function Metrics({ items }: { items: [string, number, string?][] }) {
  return (
    <div className="finance-metrics">
      {items.map(([title, amount, hint]) => (
        <div key={title}>
          <small>{title}</small>
          <strong className={amount < 0 ? 'negative' : ''}>{rupees(money(amount))}</strong>
          {hint && <small>{hint}</small>}
        </div>
      ))}
    </div>
  )
}

type Book = ReturnType<typeof ledger>
type NewEntry = (kind: Kind, values?: Partial<Draft>) => void
function Accounts({
  book,
  edit,
  create,
  filter,
  end,
}: {
  book: Book
  edit: Props['edit']
  create: NewEntry
  filter: (id: string) => void
  end: string
}) {
  const [archived, toggle] = useState(false)
  return (
    <>
      <div className="row wrap">
        <h2>Wallet · {fullDate(end)}</h2>
        <label className="inline">
          <input type="checkbox" checked={archived} onChange={(e) => toggle(e.target.checked)} />
          Show archived
        </label>
      </div>
      <div className="account-grid">
        {book.banks
          .filter((b) => archived || !b.row.archived)
          .map(({ row, balance }) => (
            <div key={row.id} className="bank-tile">
              <div className="row">
                <b className="inline">
                  <Landmark size={19} />
                  {row.title}
                </b>
                <button aria-label={`Edit ${row.title}`} onClick={() => edit(row)}>
                  <Pencil size={16} />
                </button>
              </div>
              <small>{row.archived ? 'Archived · ' : ''}Available balance</small>
              <strong>{rupees(balance)}</strong>
              <div className="row">
                <button onClick={() => filter(row.id)}>
                  Activity <ChevronRight size={14} />
                </button>
                {!row.archived && (
                  <button onClick={() => create('Expense', { accountId: row.id })}>+ Spend</button>
                )}
              </div>
            </div>
          ))}
        {book.cards
          .filter((c) => archived || !c.row.archived)
          .map(({ row, balance, billed, unbilled, statement, due, nextDue }) => (
            <div key={row.id} className="bank-tile credit-tile">
              <div className="row">
                <b className="inline">
                  <CreditCard size={19} />
                  {row.title}
                </b>
                <button aria-label={`Edit ${row.title}`} onClick={() => edit(row)}>
                  <Pencil size={16} />
                </button>
              </div>
              <small>
                {row.archived ? 'Archived · ' : ''}
                {balance < 0 ? 'Credit balance' : 'Outstanding'}
              </small>
              <strong>{rupees(Math.abs(balance))}</strong>
              {row.limit && (
                <>
                  <progress value={Math.max(0, balance)} max={row.limit} />
                  <small>
                    {Math.round((Math.max(0, balance) / row.limit) * 100)}% of {rupees(row.limit)} limit
                  </small>
                </>
              )}
              <div className="row">
                <span>Billed {rupees(billed)}</span>
                <span>Unbilled {rupees(unbilled)}</span>
              </div>
              <small>
                {statement
                  ? `Next statement ${fullDate(statement)}`
                  : 'One-off statement · edit to set a cycle'}
              </small>
              <b>
                {due
                  ? `${rupees(nextDue)} ${due < end ? 'overdue since' : 'due'} ${fullDate(due)}`
                  : 'No payment due'}
              </b>
              <div className="row">
                <button onClick={() => filter(row.id)}>
                  Activity <ChevronRight size={14} />
                </button>
                {!row.archived && (
                  <button onClick={() => create('Expense', { accountId: row.id })}>+ Spend</button>
                )}
                {balance > 0 && (
                  <button
                    onClick={() =>
                      create('Settlement', {
                        toId: row.id,
                        title: `Payment · ${row.title}`,
                        amount: billed || unbilled,
                      })
                    }
                  >
                    Log payment <ArrowUpRight size={14} />
                  </button>
                )}
              </div>
            </div>
          ))}
        <button className="new-account" onClick={() => create('Account')}>
          <Plus size={22} /> Add bank or cash account
        </button>
      </div>
      <small>
        Estimates from recorded purchases, refunds and payments. Payments reduce the oldest charges
        first. Archived balances stay in totals. Check your bank statement for the exact amount due.
      </small>
    </>
  )
}

function Holdings({ book, edit, create }: { book: Book; edit: Props['edit']; create: NewEntry }) {
  return (
    <Card
      title="Your holdings"
      action={
        <button className="link" onClick={() => create('Holding')}>
          + Holding
        </button>
      }
    >
      <p>
        Prices are manual, not live. Open Google Finance to check a ticker, then edit the holding.
        Holdings without a value are shown at cost in estimates.
      </p>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Asset</th>
              <th>Units</th>
              <th>Avg. cost</th>
              <th>Cost</th>
              <th>Price</th>
              <th>Value</th>
              <th>Open gain</th>
              <th>Realised</th>
              <th>Trade</th>
            </tr>
          </thead>
          <tbody>
            {book.holdings.map(({ row, cost, quantity, value, gain, realised }) => (
              <tr key={row.id}>
                <td>
                  <button className="name" onClick={() => edit(row)}>
                    {row.title} <Pencil size={12} />
                    <small>
                      {row.archived ? 'Archived · ' : ''}
                      {row.category}
                    </small>
                  </button>
                  {row.symbol && (
                    <a
                      className="link"
                      target="_blank"
                      rel="noreferrer"
                      href={`https://www.google.com/finance/quote/${encodeURIComponent(row.symbol)}:${row.exchange ?? 'NSE'}`}
                    >
                      {row.symbol} · Google Finance <ExternalLink size={12} />
                    </a>
                  )}
                </td>
                <td>{row.quantity === undefined ? 'Snapshot' : quantity}</td>
                <td>{quantity ? rupees(cost / quantity) : '—'}</td>
                <td>{rupees(cost)}</td>
                <td>{row.price === undefined ? '—' : rupees(row.price)}</td>
                <td>{value === undefined ? 'Not priced' : rupees(value)}</td>
                <td className={gain !== undefined && gain < 0 ? 'negative' : 'positive'}>
                  {gain === undefined ? '—' : rupees(gain)}
                  {gain !== undefined && cost > 0 && <small>{((100 * gain) / cost).toFixed(1)}%</small>}
                </td>
                <td>{rupees(realised)}</td>
                <td>
                  {!row.archived && (
                    <div className="inline">
                      <button
                        className="link"
                        onClick={() => create('Investment', { holdingId: row.id, title: row.title })}
                      >
                        Buy
                      </button>
                      {quantity > 0 && (
                        <button
                          className="link"
                          onClick={() => create('Sale', { holdingId: row.id, title: row.title })}
                        >
                          Sell
                        </button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!book.holdings.length && (
        <p>Start with a holding. Use zero opening cost and units for your first purchase.</p>
      )}
      <small>
        Realised gains are for this period using average cost. Update or split existing opening snapshots
        before adding the same assets individually.
      </small>
    </Card>
  )
}

function Reserve({
  data,
  save,
  busy,
  book,
  monthly,
}: { book: Book; monthly: number } & Pick<Props, 'data' | 'save' | 'busy'>) {
  const [target, set] = useState(data.reserveTarget ? String(data.reserveTarget) : '')
  const gap = Math.max(0, data.reserveTarget - book.reserve)
  return (
    <Card title="Emergency fund" action={<ShieldCheck size={20} />}>
      <div className="safety">
        <div
          className="donut"
          style={{
            background: `conic-gradient(#178969 ${ratio(book.reserve, data.reserveTarget)}%,#e3efea 0)`,
          }}
        >
          <div>
            <strong>{data.reserveTarget ? `${ratio(book.reserve, data.reserveTarget)}%` : '—'}</strong>
            <small>{data.reserveTarget ? 'Funded' : 'No target'}</small>
          </div>
        </div>
        <div>
          <small>Set aside</small>
          <strong>{rupees(book.reserve)}</strong>
          {data.reserveTarget > 0 && (
            <>
              <p>{rupees(gap)} left to fund</p>
              <small>
                {monthly
                  ? `${Math.ceil(gap / monthly)} more monthly transfers at ${rupees(monthly)} or less.`
                  : 'Add a Reserve budget for a timeline.'}
              </small>
            </>
          )}
        </div>
      </div>
      <form
        className="inline"
        onSubmit={(e) => {
          e.preventDefault()
          void save({ ...data, reserveTarget: Number(target) })
        }}
      >
        <label>
          Target (₹)
          <input
            required
            type="number"
            min="1"
            step="0.01"
            value={target}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <button disabled={busy} className="secondary">
          Update
        </button>
      </form>
    </Card>
  )
}

function Budget({
  budget,
  month,
  date,
  edit,
}: {
  budget: Entry[]
  month: Entry[]
  date: string
  edit: Props['edit']
}) {
  const income = total(
    budget.filter((b) => b.category === 'Income'),
    'Budget',
  )
  const allocations = budget.filter((b) => b.category !== 'Income')
  const remaining = money(income - total(allocations, 'Budget'))
  const living = budget.filter((b) => b.category === 'Living')
  const spent = (name: string) =>
    month.reduce(
      (n, r) =>
        category(r).toLowerCase() === name.toLowerCase()
          ? n + (r.kind === 'Expense' ? r.amount : r.kind === 'Refund' ? -r.amount : 0)
          : n,
      0,
    )
  return (
    <>
      <Metrics
        items={[
          ['Planned income', income],
          ['Living budget', total(living, 'Budget')],
          [
            'SIP plan',
            total(
              budget.filter((r) => r.category === 'SIP'),
              'Budget',
            ),
          ],
          [remaining < 0 ? 'Overallocated' : 'Unassigned', remaining],
        ]}
      />
      <div className="widgets">
        <Card title="Monthly allocation">
          <Breakdown parts={grouped(allocations)} caption="Allocated" />
        </Card>
        <Card title={`${pretty(date, { month: 'long' })} spending`}>
          <p>Match spending categories to Living budget titles.</p>
          <div className="fin-lines">
            {living.map((r) => (
              <button key={r.id} onClick={() => edit(r)}>
                <div className="row">
                  <b>{r.title}</b>
                  <span className={spent(r.title) > r.amount ? 'negative' : ''}>
                    {rupees(spent(r.title))} / {rupees(r.amount)}
                  </span>
                </div>
                <progress max={r.amount || 1} value={Math.max(0, spent(r.title))} />
              </button>
            ))}
          </div>
        </Card>
      </div>
      <Card title="Edit monthly plan">
        <p>These allocations repeat monthly. They never create actual spending or deposits.</p>
        <div className="budget-list">
          {budget.map((r) => (
            <button key={r.id} onClick={() => edit(r)}>
              <span>
                {r.title}
                <small>{r.category}</small>
              </span>
              <b>{rupees(r.amount)}</b>
              <Pencil size={14} />
            </button>
          ))}
        </div>
      </Card>
    </>
  )
}

function Register({
  rows,
  edit,
  namesById,
  account,
  history,
  tab,
}: {
  rows: Entry[]
  edit: Props['edit']
  namesById: Map<string, string>
  account: Entry | undefined
  history: Entry[]
  tab: Tab
}) {
  const [query, set] = useState('')
  const [limit, more] = useState(30)
  const [kind, choose] = useState('')
  const running = account && runningBalances(history, account)
  const list = rows.filter(
    (r) =>
      (!kind || r.kind === kind) &&
      [
        r.title,
        r.notes,
        r.category,
        r.method,
        r.date,
        r.kind,
        r.sip ? 'SIP' : '',
        namesById.get(r.accountId ?? ''),
        namesById.get(r.toId ?? ''),
        namesById.get(r.holdingId ?? ''),
      ]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase()),
  )
  return (
    <>
      <div className="filters">
        <label className="search">
          <Search size={15} />
          <input
            type="search"
            placeholder="Search activity"
            value={query}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <select aria-label="Transaction type" value={kind} onChange={(e) => choose(e.target.value)}>
          <option value="">All types</option>
          {[...new Set(rows.map((r) => r.kind))].map((k) => (
            <option key={k} value={k}>
              {names[k] ?? k}
            </option>
          ))}
        </select>
        <small>{list.length} entries</small>
      </div>
      <div className="register">
        {list.slice(0, limit).map((r) => {
          const fund = r.kind === 'Reserve' || r.kind === 'Saving'
          const incoming =
            fund && tab !== 'Accounts & cards'
              ? r.amount >= 0
              : ['Income', 'Refund', 'Sale'].includes(r.kind) ||
                r.amount < 0 ||
                !!(account && r.toId === account.id)
          const transfer = ['Transfer', 'Settlement'].includes(r.kind)
          const Icon = transfer ? ArrowLeftRight : incoming ? ArrowDownLeft : ArrowUpRight
          const from = namesById.get(r.accountId ?? ''),
            to = namesById.get(r.toId ?? '')
          const kindName =
            fund && tab !== 'Accounts & cards'
              ? r.amount < 0
                ? 'Withdrawal'
                : r.accountId
                  ? 'Deposit'
                  : 'Opening / unlinked'
              : r.sip
                ? 'SIP'
                : r.kind === 'Investment'
                  ? 'Buy'
                  : r.kind === 'Sale'
                    ? 'Sell'
                    : (names[r.kind] ?? r.kind)
          return (
            <button key={r.id} onClick={() => edit(r)}>
              <span className={`fin-icon ${transfer ? 'move' : incoming ? 'in' : 'out'}`}>
                <Icon size={17} />
              </span>
              <span>
                {r.title}
                <small>
                  {[
                    kindName,
                    r.category,
                    r.method,
                    r.time,
                    r.dueDate && `Due ${fullDate(r.dueDate)}`,
                    r.todo && (r.remote && !r.dirty ? 'Microsoft To Do' : 'To Do pending'),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </span>
              <span>
                {from ?? (fund ? 'Separate balance' : 'Unlinked')}
                {to && ` → ${to}`}
                <small>
                  {r.quantity ? `${r.quantity} × ${namesById.get(r.holdingId ?? '')}` : fullDate(r.date)}
                </small>
              </span>
              <span className={incoming ? 'positive' : ''}>
                {incoming ? '+' : transfer && !account ? '' : '−'}
                {rupees(Math.abs(r.amount))}
                <small>{r.quantity ? fullDate(r.date) : ''}</small>
                {running?.has(r.id) && (
                  <small>
                    {account?.kind === 'Card' ? 'Debt' : 'Balance'} {rupees(running.get(r.id)!)}
                  </small>
                )}
              </span>
              <Pencil size={14} />
            </button>
          )
        })}
      </div>
      {!list.length && <p>No matching activity. Use a quick action above or change the filters.</p>}
      {limit < list.length && (
        <button className="link" onClick={() => more(limit + 30)}>
          Show more
        </button>
      )}
    </>
  )
}

export function Finance(props: Props & { assistant: ReactNode; children: ReactNode }) {
  const { data, date, period, edit, add } = props
  const [tab, select] = useState<Tab>('Overview')
  const [all, showAll] = useState(false)
  const [source, filter] = useState('')
  const [group, groupBy] = useState('')
  const [split, setSplit] = useState('Category')
  const rows = data.rows.filter((r) => r.area === 'Finance')
  const { span, current, income, expense } = stats(rows, date, period)
  const previous = stats(rows, shift(span.start, -1), period)
  const spendingChange = money(expense - previous.expense)
  const book = ledger(rows, span.start, span.end)
  const { cash, debt, cardCredit, portfolio, savings, reserve, netWorth, cards, holdings, unpriced } =
    book
  const namesById = new Map(rows.map((r) => [r.id, r.title]))
  const accounts = rows.filter((r) => r.kind === 'Account' || r.kind === 'Card')
  const budget = rows.filter((r) => r.kind === 'Budget')
  const monthly = total(
    budget.filter((r) => r.category === 'Reserve'),
    'Budget',
  )
  const month = rows.filter((r) => inRange(r.date, range(date, 'Month')))
  const remaining = money(income - expense)
  const purchases = total(current, 'Investment')
  const sale = total(current, 'Sale')
  const deposits = current.filter((r) => r.accountId)
  const setAside = money(total(deposits, 'Saving') + total(deposits, 'Reserve'))
  const due = cards.filter((c) => c.due).sort((a, b) => a.due!.localeCompare(b.due!))
  const sourceName = (r: Entry) => namesById.get(r.accountId ?? '') ?? 'Unlinked'
  function navigate(next: Tab) {
    select(next)
    filter('')
    groupBy('')
    showAll(false)
  }
  const create: NewEntry = (kind, values) => add({ area: 'Finance', kind, date, title: '', ...values })
  const records: Partial<Record<Tab, Kind[]>> = {
    Spending: ['Expense', 'Refund'],
    Income: ['Income'],
    Investments: ['Investment', 'Sale'],
    Emergency: ['Reserve'],
    Savings: ['Saving'],
    'Accounts & cards': movements,
  }
  const types = records[tab]
  const available = (all ? rows : current).filter((r) => types?.includes(r.kind))
  const list = available
    .filter((r) => (!source || references(r, source)) && (!group || group === category(r)))
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date))
  const plans = rows.filter(
    (r) =>
      !movements.includes(r.kind) &&
      !['Account', 'Card', 'Holding', 'Budget'].includes(r.kind) &&
      (all || ['Goal', 'Habit'].includes(r.kind) || inRange(r.date, span)),
  )
  const periodSpend = current.filter((r) => r.kind === 'Expense')
  const showPlan =
    !current.some((r) => movements.includes(r.kind) && r.accountId) &&
    !income &&
    !periodSpend.length &&
    !purchases &&
    !sale
  const planned = total(
    budget.filter((b) => b.category === 'Income'),
    'Budget',
  )
  const planBreakdown = grouped(budget.filter((b) => b.category !== 'Income')).sort(
    (a, b) => b[1] - a[1],
  )
  const flow: Part[] = showPlan
    ? planBreakdown.slice(0, 5)
    : [
        ['Net spending', expense],
        ['Investments less sales', purchases - sale],
        ['Emergency + savings', setAside],
        ['Unallocated', remaining - purchases + sale - setAside],
      ]
  const composition: Part[] = [
    ['Bank & cash', cash],
    ['Investments', portfolio],
    ['Emergency', reserve],
    ['Savings', savings],
    ['Card credit', cardCredit],
  ]
  const allocation = grouped(holdings.map((h) => ({ ...h.row, amount: h.value ?? h.cost })))
  const unlinked = rows.filter(
    (r) =>
      r.date <= span.end &&
      ['Expense', 'Refund', 'Income', 'Settlement', 'Investment'].includes(r.kind) &&
      !r.accountId,
  )
  return (
    <div className="finance stack">
      <nav className="money-nav" aria-label="Finance sections">
        {(Object.keys(tabs) as Tab[]).map((name) => {
          const Icon = tabs[name]
          return (
            <button key={name} aria-pressed={tab === name} onClick={() => navigate(name)}>
              <Icon size={16} />
              {name}
            </button>
          )
        })}
      </nav>
      <div className="row wrap fin-actions">
        <div className="inline wrap">
          {shortcuts[tab].map((kind) => (
            <button key={kind} className="secondary" onClick={() => create(kind)}>
              <Plus size={14} />
              {names[kind] ?? kind}
            </button>
          ))}
        </div>
        <div className="inline">
          {props.assistant}
          <button
            title="Export finance JSON"
            aria-label="Export finance JSON"
            className="secondary"
            onClick={() =>
              download(
                'Finance.json',
                JSON.stringify(
                  {
                    version: 1,
                    rows,
                    reserveTarget: data.reserveTarget,
                    chats: data.chats.filter((c) => c.area === 'Finance'),
                  },
                  null,
                  2,
                ),
              )
            }
          >
            <Download size={15} />
          </button>
        </div>
      </div>
      {props.children}
      {tab === 'Overview' && (
        <>
          <div className="fin-top">
            <div className="wealth">
              <div className="row">
                <span className="inline">
                  <Wallet size={18} />
                  {unpriced ? 'Estimated net worth' : 'Net worth'}
                </span>
                <small>As of {fullDate(span.end)}</small>
              </div>
              <strong>{rupees(netWorth)}</strong>
              <small>
                {unpriced
                  ? `${unpriced} unpriced holding${unpriced === 1 ? '' : 's'} at cost · `
                  : 'Latest valuations · '}
                Assets less {rupees(debt)} card debt
              </small>
              <div className="asset-bar">
                {composition.map(
                  ([name, n], i) => n > 0 && <i key={name} style={{ flex: n, background: colors[i] }} />,
                )}
              </div>
              <div className="assets">
                {composition.map(
                  ([name, n], i) =>
                    (i !== 4 || n > 0) && (
                      <span key={name}>
                        <small>
                          <i style={{ background: colors[i] }} />
                          {name}
                        </small>
                        <b>{rupees(n)}</b>
                      </span>
                    ),
                )}
              </div>
            </div>
            <Card
              title="Cash after card debt"
              action={
                <button className="link" onClick={() => navigate('Accounts & cards')}>
                  Wallet <ArrowRight size={15} />
                </button>
              }
            >
              <strong className={`big ${cash < debt ? 'negative' : ''}`}>
                {rupees(money(cash - debt))}
              </strong>
              <div className="dues">
                <small>Upcoming & unpaid · estimates</small>
                {due.slice(0, 3).map((c) => (
                  <button key={c.row.id} onClick={() => navigate('Accounts & cards')}>
                    <CreditCard size={16} />
                    <span>
                      {c.row.title}
                      <small>{fullDate(c.due!)}</small>
                    </span>
                    <b>{rupees(c.nextDue)}</b>
                  </button>
                ))}
                {!due.length && <p>No open card dues.</p>}
              </div>
            </Card>
          </div>
          {!book.banks.some((b) => !b.row.archived) && (
            <button className="note" onClick={() => navigate('Accounts & cards')}>
              Set up your accounts and cards to track running balances →
            </button>
          )}
          {!!unlinked.length && (
            <div className="error">
              {unlinked.length} past or current cash movements are unlinked. They count in activity but
              not in bank or holding balances. Edit them in Accounts & cards.
            </div>
          )}
          <div className="flow-cards">
            {(
              [
                ['Income', income, 'Income', ArrowDownLeft, 'in'],
                ['Net spending', expense, 'Spending', ReceiptText, 'out'],
                ['Net invested', purchases - sale, 'Investments', TrendingUp, 'move'],
                ['Saved & reserved', setAside, 'Savings', PiggyBank, 'saved'],
              ] as const
            ).map(([title, n, dest, Icon, tone]) => (
              <button key={title} onClick={() => navigate(dest)}>
                <span className={'fin-icon ' + tone}>
                  <Icon size={18} />
                </span>
                <small>{title}</small>
                <strong>{rupees(money(n))}</strong>
                <ArrowUpRight size={15} />
              </button>
            ))}
          </div>
          <div className="widgets">
            <Card
              title={showPlan ? 'Monthly income plan' : 'Where your income went'}
              action={<span className="tag">{showPlan ? 'Budget' : period}</span>}
            >
              <div className="flow-total">
                <strong>{rupees(showPlan ? planned : remaining)}</strong>
                <small>
                  {showPlan
                    ? 'Largest allocations · no activity logged yet'
                    : `Income after spending · ${income ? `${Math.round((remaining / income) * 100)}% retained` : 'No income logged'}`}
                </small>
              </div>
              <div className="fin-lines">
                {flow.map(([title, v], i) => (
                  <div key={title}>
                    <div className="row">
                      <span>{title}</span>
                      <b className={v < 0 ? 'negative' : ''}>{rupees(money(v))}</b>
                    </div>
                    <div className="meter">
                      <i
                        style={{
                          width:
                            ratio(v, Math.max(showPlan ? planned : income, ...flow.map((p) => p[1]))) +
                            '%',
                          background: colors[i],
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
            <Card
              title={periodSpend.length ? 'Spending mix' : 'Investment mix'}
              action={
                <button
                  className="link"
                  onClick={() => navigate(periodSpend.length ? 'Spending' : 'Investments')}
                >
                  Details <ChevronRight size={14} />
                </button>
              }
            >
              <Breakdown
                parts={
                  periodSpend.length
                    ? grouped(periodSpend)
                    : holdings.map((h) => [h.row.title, h.value ?? h.cost])
                }
                caption={periodSpend.length ? 'Purchases' : unpriced ? 'Estimated' : 'Portfolio'}
              />
              {periodSpend.length > 0 && previous.expense > 0 && (
                <small className="comparison">
                  Net spending is{' '}
                  {spendingChange === 0
                    ? 'unchanged'
                    : `${rupees(Math.abs(spendingChange))} ${spendingChange > 0 ? 'higher' : 'lower'}`}{' '}
                  than the previous {period.toLowerCase()}.
                </small>
              )}
            </Card>
          </div>
          <div className="widgets">
            <CashFlow {...props} />
            <Reserve {...props} key={data.reserveTarget} book={book} monthly={monthly} />
          </div>
        </>
      )}
      {tab === 'Accounts & cards' && (
        <>
          <Metrics
            items={[
              ['Bank & cash', cash],
              ['Card debt', debt],
              ['Billed', cards.reduce((n, c) => n + c.billed, 0)],
              ['Unbilled', cards.reduce((n, c) => n + c.unbilled, 0)],
            ]}
          />
          <Accounts
            book={book}
            edit={edit}
            create={create}
            end={span.end}
            filter={(id) => {
              filter(id)
              groupBy('')
              showAll(true)
              document.getElementById('activity')?.scrollIntoView({
                behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
              })
            }}
          />
        </>
      )}
      {tab === 'Investments' && (
        <>
          <Metrics
            items={[
              [
                unpriced ? 'Estimated value' : 'Portfolio value',
                portfolio,
                `As of ${fullDate(span.end)} · latest prices`,
              ],
              ['Cost held', book.cost],
              [
                'Open gain · priced',
                portfolio - book.cost,
                unpriced ? `${unpriced} awaiting prices` : 'All holdings valued',
              ],
              ['Realised gain', book.realised, `Selected ${period.toLowerCase()}`],
            ]}
          />
          <div className="widgets">
            <Card title="Asset allocation">
              <Breakdown parts={allocation} caption={unpriced ? 'Estimated' : 'Value'} />
            </Card>
            <Card title="Investment activity">
              <div className="fin-lines">
                {(
                  [
                    ['Purchases', purchases],
                    [
                      'Of which SIPs',
                      total(
                        current.filter((r) => r.sip),
                        'Investment',
                      ),
                    ],
                    ['Sales', sale],
                    ['Net invested', purchases - sale],
                  ] as Part[]
                ).map(([k, n]) => (
                  <div className="row" key={k}>
                    <span>{k}</span>
                    <b>{rupees(n)}</b>
                  </div>
                ))}
              </div>
            </Card>
          </div>
          <Holdings book={book} edit={edit} create={create} />
        </>
      )}
      {tab === 'Emergency' && (
        <div className="widgets">
          <CashFlow {...props} initialMetric="Reserve" />
          <Reserve {...props} key={data.reserveTarget} book={book} monthly={monthly} />
        </div>
      )}
      {tab === 'Savings' && (
        <>
          <Metrics
            items={[
              ['Total savings', savings, `As of ${fullDate(span.end)}`],
              [
                'Deposits',
                total(
                  deposits.filter((r) => r.amount > 0),
                  'Saving',
                ),
              ],
              [
                'Withdrawals',
                Math.abs(
                  total(
                    deposits.filter((r) => r.amount < 0),
                    'Saving',
                  ),
                ),
              ],
              ['Net transfers', total(deposits, 'Saving')],
            ]}
          />
          <div className="widgets">
            <Card title="Savings mix">
              <Breakdown parts={[...book.pots]} caption="Positive pots" />
            </Card>
            <Card title="Your pots">
              <div className="fin-lines">
                {[...book.pots].map(([name, n]) => (
                  <button
                    key={name}
                    className="row"
                    onClick={() => create('Saving', { category: name, title: name })}
                  >
                    <span>{name}</span>
                    <b>{rupees(n)}</b>
                    <Plus size={15} />
                  </button>
                ))}
              </div>
              <p>
                Use the same pot name to add or withdraw money. These balances are separate from bank
                accounts and the emergency fund.
              </p>
            </Card>
          </div>
        </>
      )}
      {tab === 'Budgets' && <Budget budget={budget} date={date} month={month} edit={edit} />}
      {(types || tab === 'Planning') && (
        <div id="activity" className="stack">
          {types && (
            <div className="filters">
              <select
                aria-label="Account or card"
                value={source}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">All accounts & cards</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
              <select aria-label="Category" value={group} onChange={(e) => groupBy(e.target.value)}>
                <option value="">All categories</option>
                {[...new Set([...available.map(category), ...(group ? [group] : [])])]
                  .sort()
                  .map((n) => (
                    <option key={n}>{n}</option>
                  ))}
              </select>
              <button
                className="link"
                onClick={() => {
                  filter('')
                  groupBy('')
                  showAll(false)
                }}
              >
                Reset filters
              </button>
            </div>
          )}
          {tab === 'Spending' && (
            <>
              <Metrics
                items={[
                  ['Net spending', total(list, 'Expense') - total(list, 'Refund')],
                  ['Purchases', total(list, 'Expense')],
                  ['Refunds', total(list, 'Refund')],
                  [
                    'On credit',
                    total(
                      list.filter((r) =>
                        accounts.some((c) => c.kind === 'Card' && c.id === r.accountId),
                      ),
                      'Expense',
                    ),
                  ],
                ]}
              />
              <div className="widgets">
                <Card
                  title="Purchases"
                  action={
                    <select
                      aria-label="Group purchases"
                      value={split}
                      onChange={(e) => setSplit(e.target.value)}
                    >
                      <option>Category</option>
                      <option>Account / card</option>
                      <option>Merchant</option>
                    </select>
                  }
                >
                  <Breakdown
                    parts={grouped(
                      list.filter((r) => r.kind === 'Expense'),
                      split === 'Category'
                        ? category
                        : split === 'Merchant'
                          ? (r) => r.title
                          : sourceName,
                    )}
                    caption="Gross spend"
                  />
                </Card>
                <Card title="Spending by source">
                  <div className="fin-lines">
                    {grouped(
                      list.filter((r) => r.kind === 'Expense'),
                      sourceName,
                    )
                      .sort((a, b) => b[1] - a[1])
                      .map(([name, n]) => (
                        <div key={name}>
                          <div className="row">
                            <span>{name}</span>
                            <b>{rupees(n)}</b>
                          </div>
                          <progress value={n} max={total(list, 'Expense') || 1} />
                        </div>
                      ))}
                  </div>
                  <p>Repayments, investing and transfers are excluded. Refunds reduce net spending.</p>
                </Card>
              </div>
            </>
          )}
          {tab === 'Income' && (
            <Card title="Income by source">
              <Breakdown parts={grouped(list, (r) => r.category || r.title)} caption="Income" />
            </Card>
          )}
          <Card
            title={
              tab === 'Planning'
                ? 'Bills, goals & plans'
                : tab === 'Accounts & cards'
                  ? 'Account activity'
                  : `${tab} history`
            }
            action={
              <button className="link" onClick={() => showAll(!all)}>
                {all ? 'Use selected period' : 'All dates'}
              </button>
            }
          >
            {tab === 'Planning' ? (
              <Records {...props} rows={plans} />
            ) : (
              <Register
                key={tab + source + group + all + date + period}
                rows={list}
                edit={edit}
                namesById={namesById}
                account={tab === 'Accounts & cards' ? accounts.find((a) => a.id === source) : undefined}
                history={rows}
                tab={tab}
              />
            )}
          </Card>
        </div>
      )}
    </div>
  )
}
