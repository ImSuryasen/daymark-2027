import { lazy, Suspense, useState } from 'react'
import { Search, Trash2 } from 'lucide-react'
import {
  actionable,
  areas,
  entry,
  isBillReminder,
  isScheduledEvent,
  kindLabels,
  kinds,
  newCalendarId,
  noteLimit,
  options,
  planningKinds,
  periods,
  shift,
  stages,
  uid,
  units,
  type Entry,
  type Draft,
  type Kind,
  type Notes,
} from './model'
import { explain, lookup } from './storage'
import { amountLabel, FinanceFields } from './finance-fields'
import { references } from './ledger'

export const NotesEditor = lazy(() => import('./notes-editor'))

export function Editor({
  draft,
  rows,
  commit,
  remove,
  live,
  calendarConnected,
  todoAccount,
  connectTodo,
  busy,
}: {
  draft: Draft
  rows: Entry[]
  commit: (records: Entry[]) => void
  remove: (id: string) => void
  live: boolean
  calendarConnected: boolean
  todoAccount: string | null
  connectTodo: () => void
  busy: boolean
}) {
  const [r, set] = useState<Draft>(() => ({ ...draft, todo: draft.todo ?? !draft.id }))
  const [notes, setNotes] = useState<Notes>(() => ({
    notes: draft.notes ?? '',
    noteFormat: draft.noteFormat,
  }))
  const [repeat, setRepeat] = useState(1)
  const [interval, setInterval] = useState(7)
  const [error, report] = useState('')
  const [foods, show] = useState<Awaited<ReturnType<typeof lookup>>>([])
  const [per100, setCalories] = useState<number>()
  const [loading, wait] = useState(false)
  const patch = (values: Partial<Draft>) => set({ ...r, ...values })
  const kind = r.kind
  const writing = kind === 'Plan' || kind === 'Review'
  const notebook = (
    <Suspense fallback={<small className="full">Loading notes…</small>}>
      <NotesEditor value={notes} onChange={setNotes} />
    </Suspense>
  )
  const task = actionable(r)
  const hasOwnTime = task || kind === 'Habit' || !!r.todo
  const schedule = {
    date: r.date,
    time: r.calendar || r.todo ? r.time : undefined,
    calendar: r.calendar,
    todo: r.todo,
    dueDate: r.dueDate,
  }
  const typeOption = (k: Kind) => (
    <option key={k} value={k}>
      {kindLabels[k] ?? k}
    </option>
  )
  function changeType(area: Draft['area'], next: Kind) {
    report('')
    setRepeat(1)
    setInterval(7)
    setCalories(undefined)
    show([])
    set({
      area,
      kind: next,
      project: area === 'Business' && next !== 'Idea' ? r.project : undefined,
      title: r.title,
      ...schedule,
    })
  }
  const unit = units[kind]
  const financial = r.area === 'Finance' && unit?.startsWith('₹')
  const linked = !!r.id && rows.some((row) => references(row, r.id!))
  const asset = kind === 'Card' || kind === 'Account' || kind === 'Holding'
  const spend = kind === 'Expense' || kind === 'Refund'
  const choices =
    kind === 'Idea'
      ? stages
      : kind === 'Budget'
        ? ['Income', 'Living', 'Reserve', 'SIP', 'Travel', 'Family', 'Business', 'Wedding', 'Buffer']
        : spend
          ? [
              ...new Set([
                'Groceries',
                'Dining',
                'Transport',
                'Rent',
                'Shopping',
                'Health',
                'Entertainment',
                'Utilities',
                'Travel',
                'Family',
                'Other',
                ...rows
                  .filter((e) => e.kind === 'Budget' && e.category === 'Living')
                  .map((e) => e.title),
                ...rows
                  .filter((e) => e.kind === 'Expense' || e.kind === 'Refund')
                  .map((e) => e.category)
                  .filter(Boolean),
              ]),
            ]
          : kind === 'Holding'
            ? ['Stocks', 'Mutual funds', 'ETF', 'Gold', 'Fixed deposit', 'Bonds', 'Other']
            : Array.from(
                new Set(
                  rows
                    .filter((e) => e.kind === kind && e.area === r.area && e.category)
                    .map((e) => e.category),
                ),
              )
  const search = async () => {
    wait(true)
    report('')
    try {
      const results = await lookup(r.title)
      show(results)
      if (!results.length) report('No USDA match. Try an ingredient or enter calories manually.')
    } catch (e) {
      report(explain(e))
    } finally {
      wait(false)
    }
  }
  return (
    <form
      className={writing ? 'form entry-form writing' : 'form entry-form'}
      onSubmit={(e) => {
        e.preventDefault()
        try {
          const list = Array.from({ length: kind === 'Task' ? repeat : 1 }, (_, i) =>
            entry({
              ...r,
              ...notes,
              id: r.id ?? uid(),
              calendar: r.calendar && { ...r.calendar, id: i ? newCalendarId() : r.calendar.id },
              date: shift(r.date || draft.date, i * interval),
              dueDate: r.dueDate ? shift(r.dueDate, i * interval) : undefined,
              dirty: !!r.todo,
              period: kind === 'Plan' || kind === 'Review' ? (r.period ?? 'Day') : undefined,
            }),
          )
          commit(list)
        } catch (e) {
          report(explain(e))
        }
      }}
    >
      <label>
        Area
        <select
          disabled={!!r.id}
          value={r.area}
          onChange={(e) => {
            const area = areas[e.target.selectedIndex]!
            if (
              options(area).includes(kind) ||
              (kind === draft.kind && (kind === 'Plan' || kind === 'Review'))
            ) {
              set({ ...r, area, project: undefined })
              report('')
            } else changeType(area, kinds[area][0])
          }}
        >
          {areas.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </label>
      <label>
        Entry type
        <select
          disabled={!!r.id}
          value={kind}
          onChange={(e) => changeType(r.area, e.target.value as Kind)}
        >
          <optgroup label={r.area}>{kinds[r.area].map(typeOption)}</optgroup>
          <optgroup label="Planning">
            {planningKinds[r.area].map(typeOption)}
            {!options(r.area).includes(kind) && typeOption(kind)}
          </optgroup>
        </select>
      </label>
      {r.area === 'Business' && kind !== 'Idea' && (
        <label className="full">
          Business idea
          <select
            value={r.project ?? ''}
            onChange={(e) => patch({ project: e.target.value || undefined })}
          >
            <option value="">General</option>
            {rows
              .filter((e) => e.kind === 'Idea')
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
          </select>
        </label>
      )}
      <label className="full">
        {kind === 'Meal'
          ? 'Food or ingredient'
          : asset
            ? `${kind} name`
            : kind === 'Body measurement'
              ? 'Measurement name (e.g. waist)'
              : spend
                ? 'Merchant or description'
                : 'Title'}
        <input
          autoFocus
          required
          maxLength={300}
          value={r.title}
          onChange={(e) => patch({ title: e.target.value })}
        />
      </label>
      {writing && notebook}
      {kind === 'Meal' && (
        <>
          <div className="full">
            <button
              className="secondary"
              type="button"
              disabled={loading || !r.title.trim() || !live}
              onClick={search}
            >
              <Search size={16} /> {loading ? 'Looking up…' : 'Find food in USDA'}
            </button>
            <p>
              {live
                ? 'Lookup sends the food name only. Log ingredients individually; estimates vary by preparation.'
                : 'Sign in for online lookup. You can enter calories manually.'}
            </p>
            {foods.map((f) => (
              <button
                key={f.fdcId}
                className="food"
                type="button"
                onClick={() => {
                  setCalories(f.kcal)
                  show([])
                  patch({
                    title: f.name,
                    grams: r.grams ?? 100,
                    amount: Math.round((f.kcal * (r.grams ?? 100)) / 100),
                    source: `USDA FDC ${f.fdcId} · ${f.kcal} kcal / 100 g`,
                  })
                }}
              >
                {f.name} · {f.kcal} kcal / 100 g
              </button>
            ))}
            {r.source && <small>{r.source} · editable estimate</small>}
          </div>
          <label>
            Serving (grams)
            <input
              type="number"
              min="0.1"
              step="any"
              value={r.grams ?? ''}
              onChange={(e) => {
                const grams = Number(e.target.value)
                const rate = per100 ?? (r.grams ? ((r.amount ?? 0) * 100) / r.grams : undefined)
                patch({
                  grams,
                  amount: rate === undefined ? r.amount : Math.round((grams * rate) / 100),
                })
              }}
            />
          </label>
        </>
      )}
      {unit && kind !== 'Saving' && kind !== 'Reserve' && (
        <label>
          {kind === 'Goal'
            ? 'Current progress'
            : kind === 'Review'
              ? 'Rating (1–5)'
              : r.area === 'Personal' && unit === 'min'
                ? 'Time spent (min)'
                : isBillReminder(kind)
                  ? 'Expected amount (₹)'
                  : financial
                    ? amountLabel(kind)
                    : `Value (${unit})`}
          <input
            type="number"
            step={financial ? '0.01' : 'any'}
            min={
              ['Saving', 'Reserve', 'Account', 'Metric'].includes(kind)
                ? undefined
                : kind === 'Review'
                  ? 1
                  : 0
            }
            max={kind === 'Review' ? 5 : kind === 'Grade' ? 100 : undefined}
            required
            value={r.amount ?? ''}
            onChange={(e) =>
              patch({ amount: e.target.value === '' ? undefined : Number(e.target.value) })
            }
          />
        </label>
      )}
      {financial && <FinanceFields key={kind} r={r} rows={rows} patch={patch} />}
      {isBillReminder(kind) && (
        <small className="full">
          One reminder for this due date. Completing it does not move money. Log the actual expense or
          card payment separately.
        </small>
      )}
      {(kind === 'Goal' || (kind === 'Holding' && r.quantity === undefined && r.id)) && (
        <label>
          {kind === 'Goal' ? 'Target' : 'Market value (₹, optional)'}
          <input
            type="number"
            min="0"
            step="any"
            required={kind === 'Goal'}
            value={r.target ?? ''}
            onChange={(e) =>
              patch({ target: e.target.value === '' ? undefined : Number(e.target.value) })
            }
          />
        </label>
      )}
      <label>
        {r.calendar
          ? 'Start date'
          : isScheduledEvent(kind)
            ? 'Event date'
            : kind === 'Card' && !!r.id && !r.statementDay
              ? 'Statement date'
              : asset
                ? 'Opening date'
                : kind === 'Habit'
                  ? 'Starts'
                  : 'Entry date'}
        <input
          type="date"
          required={!!r.calendar}
          value={r.date}
          onChange={(e) => patch({ date: e.target.value })}
        />
        {!r.calendar && !r.date && <small>Will use {draft.date} for Daymark reporting.</small>}
      </label>
      {(hasOwnTime || r.calendar) && (
        <label>
          {r.calendar ? 'Start time (IST)' : 'Time (IST, optional)'}
          <input
            type="time"
            required={!!r.calendar}
            value={r.time ?? ''}
            onChange={(e) => patch({ time: e.target.value || undefined })}
          />
        </label>
      )}
      <div className="full calendar-option">
        <label className="inline">
          <input
            type="checkbox"
            checked={!!r.todo}
            onChange={(e) => patch({ todo: e.target.checked })}
          />
          Add to Microsoft To Do
        </label>
        {(r.todo || task || kind === 'Goal' || r.dueDate) && (
          <label>
            Due date (optional)
            <input
              type="date"
              value={r.dueDate ?? ''}
              onChange={(e) => patch({ dueDate: e.target.value || undefined })}
            />
          </label>
        )}
        {r.todo && (
          <>
            <p>
              Copies this entry, including notes and any financial or health details, to your Microsoft
              Tasks list. A time sets a reminder on the due date or, if blank, the entry date.
            </p>
            {live ? (
              todoAccount ? (
                <small>Connected: {todoAccount}</small>
              ) : (
                <button className="secondary" type="button" disabled={busy} onClick={connectTodo}>
                  Sign in to Microsoft To Do
                </button>
              )
            ) : (
              <small>Preview only. No entry will be sent.</small>
            )}
          </>
        )}
        {!r.todo && r.remote && <small>Sync will stop. The existing Microsoft task will remain.</small>}
      </div>
      <div className="full calendar-option">
        <label className="inline">
          <input
            type="checkbox"
            checked={!!r.calendar}
            onChange={(e) =>
              patch({
                time: e.target.checked || hasOwnTime ? r.time : undefined,
                calendar: e.target.checked
                  ? (draft.calendar ?? { duration: 30, reminders: [10, 0] })
                  : undefined,
              })
            }
          />
          Add to Google Calendar
        </label>
        {r.calendar && (
          <>
            <div className="form">
              <label>
                Duration (minutes)
                <input
                  type="number"
                  required
                  min={1}
                  max={1440}
                  value={r.calendar.duration ?? ''}
                  onChange={(e) =>
                    patch({
                      calendar: {
                        ...r.calendar,
                        duration: e.target.value === '' ? undefined : e.target.valueAsNumber,
                      },
                    })
                  }
                />
              </label>
              <label>
                Notifications
                <select
                  value={r.calendar.reminders?.join(',') ?? '10,0'}
                  onChange={(e) =>
                    patch({
                      calendar: {
                        ...r.calendar,
                        reminders: e.target.value ? e.target.value.split(',').map(Number) : [],
                      },
                    })
                  }
                >
                  <option value="10,0">10 min before + at start</option>
                  <option value="15,0">15 min before + at start</option>
                  <option value="30,0">30 min before + at start</option>
                  <option value="10">10 min before</option>
                  <option value="0">At start</option>
                  <option value="">None</option>
                </select>
              </label>
            </div>
            <p>
              {!live
                ? 'Preview only. Sign in to schedule events.'
                : !calendarConnected
                  ? 'After saving, connect Google Calendar in Settings & data to send scheduled entries.'
                  : 'Google receives the title, schedule and completion status, not your notes or amounts.'}
              {kind === 'Habit' && ' Only the start date is added, not the repeating weekdays.'}
            </p>
          </>
        )}
        {draft.calendar && !r.calendar && (
          <p>Saving will remove this event from your Daymark calendar.</p>
        )}
      </div>
      {kind === 'Habit' && (
        <>
          <label>
            Ends (optional)
            <input
              type="date"
              min={r.date}
              value={r.end ?? ''}
              onChange={(e) => patch({ end: e.target.value || undefined })}
            />
          </label>
          <div className="full inline days">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((name, i) => (
              <button
                type="button"
                key={i}
                aria-pressed={r.days?.includes(i) ?? false}
                onClick={() =>
                  patch({
                    days: r.days?.includes(i) ? r.days.filter((n) => n !== i) : [...(r.days ?? []), i],
                  })
                }
              >
                {name}
              </button>
            ))}
          </div>
        </>
      )}
      {(kind === 'Plan' || kind === 'Review') && (
        <label>
          Period
          <select
            value={r.period ?? 'Day'}
            onChange={(e) => patch({ period: periods[e.target.selectedIndex] })}
          >
            {periods.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
      )}
      <label>
        {kind === 'Idea'
          ? 'Stage'
          : kind === 'Saving'
            ? 'Savings pot'
            : kind === 'Holding'
              ? 'Asset class'
              : kind === 'Budget'
                ? 'Allocation group'
                : kind === 'Goal' || kind === 'Metric'
                  ? 'Unit or category'
                  : 'Category'}
        <input
          list="categories"
          required={kind === 'Saving' && !r.id}
          value={r.category ?? ''}
          onChange={(e) => patch({ category: e.target.value })}
        />
        <datalist id="categories">
          {choices.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </datalist>
      </label>
      {(task || kind === 'Goal') && (
        <label>
          Priority
          <select
            value={r.priority ?? 'Normal'}
            onChange={(e) => patch({ priority: e.target.value as Entry['priority'] })}
          >
            <option>High</option>
            <option>Normal</option>
            <option>Low</option>
          </select>
        </label>
      )}
      {kind === 'Task' && !r.id && (
        <>
          <label>
            Occurrences
            <input
              type="number"
              required
              min="1"
              max="365"
              value={repeat}
              onChange={(e) => setRepeat(Number(e.target.value))}
            />
          </label>
          {repeat > 1 && (
            <label>
              Repeat
              <select value={interval} onChange={(e) => setInterval(Number(e.target.value))}>
                <option value={1}>Daily</option>
                <option value={7}>Weekly</option>
              </select>
            </label>
          )}
        </>
      )}
      {kind === 'Budget' && (
        <p className="full">
          Monthly allocations apply throughout the year. Use Income for the monthly pay line and Reserve
          for the priority transfer.
        </p>
      )}
      {!writing && notebook}
      {(task || r.todo) && (
        <label className="inline">
          <input
            type="checkbox"
            checked={r.done ?? false}
            onChange={(e) => patch({ done: e.target.checked })}
          />
          Completed
        </label>
      )}
      {(kind === 'Goal' || (asset && r.id)) && (
        <label className="inline">
          <input
            type="checkbox"
            checked={r.archived ?? false}
            onChange={(e) => patch({ archived: e.target.checked })}
          />
          Archived
        </label>
      )}
      {asset && linked && (
        <small className="full">
          Linked transactions exist. Archive to hide this from new entries while keeping balances and
          history. Delete only after reassigning all links.
        </small>
      )}
      {r.remote && (
        <button
          type="button"
          className="link"
          onClick={() =>
            patch({ todo: false, remote: undefined, synced: undefined, syncedDone: undefined })
          }
        >
          Unlink from To Do
        </button>
      )}
      {error && <p className="error full">{error}</p>}
      <div className="row full">
        {r.id ? (
          <button
            type="button"
            className="danger"
            disabled={busy || linked}
            onClick={() => remove(r.id!)}
          >
            <Trash2 size={16} /> Delete
          </button>
        ) : (
          <span />
        )}
        <button className="primary" disabled={busy || notes.notes.length > noteLimit}>
          {busy ? 'Saving…' : r.id ? 'Save changes' : 'Add entry'}
        </button>
      </div>
    </form>
  )
}
