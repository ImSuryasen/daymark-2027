import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Download,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Settings2,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react'
import {
  areas,
  periods,
  range,
  schema,
  shift,
  startDate,
  periodName,
  widgets,
  type Area,
  type Data,
  type Draft,
  type Entry,
  type Period,
} from './model'
import { Dashboard, icons, labels, Card } from './dashboard'
import { Planner, Channel } from './workspace'
import { Editor } from './editor'
import { db, download, explain, financeCSV, load, readFinance, save, type Snapshot } from './storage'
import { sample, sampleDate } from './sample'
import { useCalendar } from './calendar'
import { references } from './ledger'
import './style.css'

type Page = Area | 'Overview' | 'Planner' | 'Settings'
const titles = {
  ...labels,
  Overview: 'Life overview',
  Planner: 'Planner & reviews',
  Settings: 'Settings & data',
}
const logo = (
  <div className="brand">
    <img className="mark" src="./daymark.svg" width="36" height="36" alt="" />
    Daymark <em>27</em>
  </div>
)
function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="row">
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X size={19} />
        </button>
      </div>
      {children}
    </dialog>
  )
}
function SignIn({ preview }: { preview: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, report] = useState('')
  const [pending, wait] = useState(false)
  return (
    <main className="auth">
      {logo}
      <form
        className="card stack"
        onSubmit={async (e) => {
          e.preventDefault()
          wait(true)
          try {
            const result = await db!.auth.signInWithPassword({ email, password })
            if (result.error) report(result.error.message)
          } catch (err) {
            report(explain(err))
          } finally {
            wait(false)
          }
        }}
      >
        <h2>Open your planner</h2>
        <small>
          Daymark is a personal planner for tasks, goals and reviews. Daymark Calendar optionally
          schedules entries you select on a separate Google calendar with reminders.
        </small>
        <label>
          Email
          <input
            required
            autoComplete="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Password
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={pending}>
          Sign in
        </button>
        <button type="button" className="link" onClick={preview}>
          Explore sample workspace
        </button>
        <a className="link" href="./privacy.html">
          Calendar privacy policy
        </a>
      </form>
    </main>
  )
}
function App() {
  const [owner, setOwner] = useState<string | null | undefined>(db ? undefined : null)
  const [demo, preview] = useState(!db)
  useEffect(() => {
    if (db) {
      const { data } = db.auth.onAuthStateChange((event, session) => {
        setOwner(session?.user.id ?? null)
        if (event === 'SIGNED_OUT') void import('./microsoft').then((m) => m.disconnect())
      })
      return () => data.subscription.unsubscribe()
    }
  }, [])
  if (owner === undefined) return <p>Opening your workspace…</p>
  if (!owner && !demo) return <SignIn preview={() => preview(true)} />
  return <Shell key={owner ?? 'demo'} owner={owner} exit={() => preview(false)} />
}
function Shell({ owner, exit }: { owner: string | null; exit: () => void }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(() =>
    owner ? null : { data: sample(), revision: 0 },
  )
  const [page, setPage] = useState<Page>(() =>
    location.search.includes('state=') ? 'Settings' : 'Overview',
  )
  const calendar = useCalendar(owner, snapshot?.data.rows)
  const [date, setDate] = useState(owner ? startDate : () => sampleDate)
  const generalPeriod = useState<Period>('Year')
  const financePeriod = useState<Period>('Month')
  const [period, setPeriod] = page === 'Finance' ? financePeriod : generalPeriod
  const [drawer, menu] = useState(false)
  const [draft, edit] = useState<Draft>()
  const [layout, customize] = useState<Data['layout']>()
  const [project, select] = useState('')
  const [busy, wait] = useState(false)
  const [error, report] = useState('')
  const [notice, notify] = useState('')
  const [syncing, connect] = useState(false)
  useEffect(() => {
    if (!owner || busy || draft || layout) return
    let active = true
    const refresh = async () => {
      try {
        const next = await load(owner)
        if (active) setSnapshot((old) => (old && old.revision >= next.revision ? old : next))
      } catch (err) {
        if (active) report(`Unable to load planner: ${explain(err)}`)
      }
    }
    void refresh()
    window.addEventListener('focus', refresh)
    return () => {
      active = false
      window.removeEventListener('focus', refresh)
    }
  }, [owner, busy, draft, layout])
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => notify(''), 3800)
    return () => clearTimeout(id)
  }, [notice])
  if (!snapshot)
    return (
      <main className="auth">
        <p>{error || 'Loading your planner…'}</p>
        <button className="primary" onClick={() => location.reload()}>
          Retry
        </button>
        <button className="link" onClick={() => db?.auth.signOut()}>
          Sign out
        </button>
      </main>
    )
  const { data, revision } = snapshot
  const { rows } = data
  const live = !!owner
  const go = (p: Page) => {
    setPage(p)
    menu(false)
    select('')
    window.scrollTo(0, 0)
  }
  const close = () => {
    edit(undefined)
    customize(undefined)
  }
  async function persist(next: Data, message = 'Saved') {
    if (busy) return false
    wait(true)
    report('')
    try {
      const checked = schema.parse(next)
      const result = owner
        ? await save(owner, revision, checked)
        : { data: checked, revision: revision + 1 }
      setSnapshot(result)
      close()
      notify(owner ? message : 'Updated in preview only')
      if (owner && syncing && next.rows.some((r) => r.kind === 'Task' && r.dirty)) {
        try {
          const updated = await (await import('./microsoft')).syncTasks(next.rows)
          setSnapshot(await save(owner, result.revision, { ...next, rows: updated }))
        } catch (err) {
          connect(false)
          report(`Planner saved. To Do sync stopped: ${explain(err)}`)
        }
      }
      return true
    } catch (err) {
      report(explain(err))
      return false
    } finally {
      wait(false)
    }
  }
  function commit(records: Entry[]) {
    // Preserve the order of same-day purchases and sales when editing a trade.
    const next = new Map(rows.map((r) => [r.id, r]))
    for (const record of records) next.set(record.id, record)
    void persist({ ...data, rows: [...next.values()] }).then((ok) => {
      if (ok && records[0]?.kind === 'Idea') select(records[0].id)
    })
  }
  function remove(id: string) {
    if (rows.some((r) => references(r, id))) {
      report('This account, card or holding has linked transactions. Archive it to keep its history.')
      return
    }
    if (rows.some((r) => r.project === id) || data.chats.some((c) => c.project === id)) {
      report('An idea with linked records or conversations cannot be deleted.')
      return
    }
    if (
      confirm(
        'Delete this entry? Linked Google Calendar events will be removed on sync. Microsoft To Do copies must be removed separately.',
      )
    ) {
      void persist({ ...data, rows: rows.filter((r) => r.id !== id) }).then((ok) => {
        if (ok && id === project) select('')
      })
    }
  }
  async function transfer(action: 'sync' | 'push' | 'pull') {
    if (!owner || busy) return
    if (
      !confirm(
        action === 'sync'
          ? 'Sync all planner tasks, including notes, with the Daymark 2027 list in your personal Microsoft account? Changes will also sync on task edits in this session.'
          : action === 'push'
            ? 'Send finance records to your personal OneDrive, replacing Daymark-2027.csv?'
            : 'Read Daymark-2027.csv from your personal OneDrive?',
      )
    )
      return
    wait(true)
    report('')
    try {
      const ms = await import('./microsoft')
      if (action === 'push') {
        await ms.drive(financeCSV(rows))
        notify('Uploaded to OneDrive')
      }
      if (action === 'pull') {
        const replacement = readFinance(await ms.drive()).map((r) => {
          const original = rows.find(
            (old) => old.id === r.id && old.area === 'Finance' && old.kind === r.kind,
          )
          return original?.calendar ? { ...r, calendar: original.calendar } : r
        })
        if (
          replacement.length &&
          confirm(`Replace all finance records with ${replacement.length} entries from OneDrive?`)
        ) {
          await persist(
            { ...data, rows: [...rows.filter((r) => r.area !== 'Finance'), ...replacement] },
            'Imported finance records',
          )
        } else if (!replacement.length) report('No finance records found.')
      }
      if (action === 'sync') {
        const updated = await ms.syncTasks(rows)
        connect(await persist({ ...data, rows: updated }, 'Tasks synced'))
      }
    } catch (err) {
      report(explain(err))
    } finally {
      wait(false)
    }
  }
  const area = page === 'Overview' || page === 'Planner' || page === 'Settings' ? undefined : page
  const change = (r: Entry) => commit([{ ...r, dirty: r.kind === 'Task' }])
  const props = { data, date, period, edit, change, go, add: edit, save: persist, live, busy }
  const nav = (p: Page) => {
    const Icon =
      p === 'Overview'
        ? LayoutDashboard
        : p === 'Planner'
          ? CalendarRange
          : p === 'Settings'
            ? Settings2
            : icons[p]
    return (
      <button key={p} className={p === page ? 'active' : ''} onClick={() => go(p)}>
        <Icon size={18} />
        {p === 'Overview' ? 'Overview' : titles[p]}
      </button>
    )
  }
  const span = range(date, period)
  const alert = error && (
    <div role="alert" className="error row">
      {error}
      <button aria-label="Dismiss" onClick={() => report('')}>
        <X size={16} />
      </button>
    </div>
  )
  return (
    <div className="app">
      {drawer && <button className="shade" aria-label="Close navigation" onClick={() => menu(false)} />}
      <aside className={drawer ? 'shown' : ''}>
        {logo}
        <nav>
          <small>Workspace</small>
          {nav('Overview')}
          {nav('Planner')}
          <small>Life areas</small>
          {areas.map(nav)}
        </nav>
        <div className="bottom">
          {nav('Settings')}
          <div className="profile">
            <span>{live ? '27' : 'S'}</span>
            <div>
              <b>{live ? 'My workspace' : 'Sample workspace'}</b>
              <small>{live ? 'Supabase · Private' : 'Preview · Not saved'}</small>
            </div>
            {db && (
              <button
                aria-label={live ? 'Sign out' : 'Back to sign in'}
                onClick={async () => {
                  if (live && db) {
                    const { error } = await db.auth.signOut()
                    if (error) {
                      report(error.message)
                      return
                    }
                  }
                  exit()
                }}
              >
                <LogOut size={16} />
              </button>
            )}
          </div>
        </div>
      </aside>
      <main className="main">
        <header>
          <div className="inline">
            <button className="mobile" aria-label="Menu" onClick={() => menu(true)}>
              <Menu size={21} />
            </button>
            <span className="crumb">
              Workspace <ChevronRight size={14} />
            </span>
            <b>{page}</b>
          </div>
          <div className="inline">
            <button className="status" onClick={() => go('Settings')}>
              {live ? <Cloud size={15} /> : <i />}
              {busy ? 'Saving…' : live ? 'Cloud workspace' : 'Sample data'}
            </button>
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                edit({
                  area: area ?? 'Finance',
                  kind: page === 'Finance' ? 'Expense' : 'Task',
                  title: '',
                  date,
                  project: area === 'Business' ? project || undefined : undefined,
                })
              }
            >
              <Plus size={17} /> Add entry
            </button>
          </div>
        </header>
        <div className="body">
          <div className="row heading wrap">
            <div>
              <h1>{titles[page]}</h1>
              {page === 'Overview' && <p>Five areas, one year in focus.</p>}
            </div>
            {page !== 'Settings' && (
              <div className="controls inline">
                <div className="segmented">
                  {periods.map((p) => (
                    <button key={p} aria-pressed={p === period} onClick={() => setPeriod(p)}>
                      {p}
                    </button>
                  ))}
                </div>
                <div className="datebox inline">
                  <button aria-label="Previous period" onClick={() => setDate(shift(span.start, -1))}>
                    <ChevronLeft size={15} />
                  </button>
                  <label>
                    <CalendarDays size={15} />
                    {periodName(date, period)}
                    <input
                      aria-label="Selected date"
                      type="date"
                      value={date}
                      onChange={(e) => {
                        if (e.target.value) setDate(e.target.value)
                      }}
                    />
                  </label>
                  <button aria-label="Next period" onClick={() => setDate(shift(span.end, 1))}>
                    <ChevronRight size={15} />
                  </button>
                </div>
                {page === 'Overview' && (
                  <button
                    className="secondary"
                    aria-label="Customize overview"
                    onClick={() => customize(data.layout)}
                  >
                    <SlidersHorizontal size={16} />
                  </button>
                )}
              </div>
            )}
          </div>
          {!draft && !layout && alert}
          {live &&
            page !== 'Settings' &&
            (calendar.error || (!calendar.connected && !calendar.working && calendar.scheduled > 0)) && (
              <div className="row error wrap" role="alert">
                <span>
                  Google Calendar sync pending. {calendar.error || 'Connect to send selected tasks.'}
                </span>
                <button className="link" onClick={() => go('Settings')}>
                  Calendar settings
                </button>
              </div>
            )}
          {live && !rows.length && page !== 'Settings' && (
            <Card title="Start your year">
              <p>Import your private starter file or add your first entry.</p>
              <button className="primary" onClick={() => go('Settings')}>
                Import data
              </button>
            </Card>
          )}
          {page === 'Overview' && <Dashboard {...props} />}
          {page === 'Planner' && <Planner {...props} />}
          {area && <Channel key={area} {...props} area={area} project={project} select={select} />}
          {page === 'Settings' && (
            <div className="stack">
              <Card title={live ? 'Private workspace' : 'Sample workspace'}>
                <p>
                  {live
                    ? 'Saved to Supabase after each change. Refocus the window to load changes from another device.'
                    : 'Fictional 2027 data. Changes reset on refresh. Sign in to import or save real records.'}
                </p>
                {!db && (
                  <p>
                    Configure Supabase as described in the setup guide to enable sign-in and imports.
                  </p>
                )}
                <div className="inline wrap">
                  <button
                    className="secondary"
                    onClick={() => download('daymark-backup.json', JSON.stringify(data, null, 2))}
                  >
                    <Download size={16} /> JSON backup
                  </button>
                  <button
                    className="secondary"
                    onClick={() => download('finance.csv', financeCSV(rows))}
                  >
                    Finance CSV
                  </button>
                  {live && (
                    <label className="primary file">
                      <Upload size={16} /> Import private JSON
                      <input
                        type="file"
                        accept=".json"
                        disabled={busy}
                        onChange={async (e) => {
                          const file = e.target.files?.[0]
                          e.target.value = ''
                          if (!file) return
                          try {
                            const next = schema.parse(JSON.parse(await file.text()))
                            if (
                              confirm(
                                `Replace your entire planner with ${next.rows.length} records? Back up your current data first.`,
                              )
                            ) {
                              connect(false)
                              if (await persist(next, 'Planner imported')) go('Overview')
                            }
                          } catch (err) {
                            report(explain(err))
                          }
                        }}
                      />
                    </label>
                  )}
                </div>
              </Card>
              <Card
                title="Google Calendar"
                action={
                  <span className="tag">
                    {calendar.working
                      ? 'Syncing…'
                      : calendar.error
                        ? 'Needs attention'
                        : calendar.connected
                          ? 'Connected'
                          : 'Not connected'}
                  </span>
                }
              >
                <p>
                  Check Add to Google Calendar on any entry to send its title, schedule and completion
                  status to a separate Daymark calendar. Only Daymark-created calendars are accessible.
                  Edits sync from Daymark to Google, not the other way around.
                </p>
                <p>
                  {calendar.scheduled} selected · Turn on Daymark calendar sync and notifications on your
                  devices. Completing a task stops its reminders. Habits create one event on their start
                  date. Unchecking or deleting an entry removes the event on sync.
                </p>
                {calendar.error && (
                  <p className="error" role="alert">
                    {calendar.error}
                  </p>
                )}
                <div className="inline wrap">
                  {live && (
                    <button
                      className="primary"
                      disabled={!live || calendar.working}
                      onClick={() => calendar.change('connect')}
                    >
                      {calendar.connected || calendar.error
                        ? 'Reconnect Google Calendar'
                        : 'Connect Google Calendar'}
                    </button>
                  )}
                  <button
                    className="secondary"
                    disabled={!live || calendar.working}
                    onClick={calendar.sync}
                  >
                    Sync calendar
                  </button>
                  {calendar.connected && (
                    <button
                      className="secondary"
                      disabled={calendar.working}
                      onClick={() => {
                        if (
                          confirm(
                            'Revoke access? Existing events and reminders will stay in Google Calendar.',
                          )
                        )
                          void calendar.change('disconnect')
                      }}
                    >
                      Disconnect Calendar
                    </button>
                  )}
                  <a className="link" href="./privacy.html">
                    Calendar privacy policy
                  </a>
                </div>
              </Card>
              <Card title="Microsoft personal account">
                <p>
                  Use a dedicated Daymark 2027 list. Sync imports new To Do items into Professional. The
                  planner sends task edits while connected; sync again to fetch remote changes. Deletions
                  stay local.
                </p>
                <div className="inline wrap">
                  <button
                    className="secondary"
                    disabled={!live || busy}
                    onClick={() => transfer('sync')}
                  >
                    Sync To Do
                  </button>
                  {syncing && (
                    <button
                      className="secondary"
                      onClick={() => {
                        connect(false)
                        void import('./microsoft').then((m) => m.disconnect())
                      }}
                    >
                      Disconnect
                    </button>
                  )}
                  <button
                    disabled={!live || busy}
                    className="secondary"
                    onClick={() => transfer('push')}
                  >
                    Upload finance CSV
                  </button>
                  <button
                    disabled={!live || busy}
                    className="secondary"
                    onClick={() => transfer('pull')}
                  >
                    Import from OneDrive
                  </button>
                </div>
                <p>
                  OneDrive uses a manual CSV snapshot in the app folder. Imports replace finance entries,
                  not your reserve target.
                </p>
              </Card>
              <Card title="Food & AI">
                <p>
                  Configure the Supabase assistant function for USDA lookup and channel-specific chat.
                  Use the lookup in a new Meal entry or open Ask assistant inside an area. Only send
                  information you want to share with the provider.
                </p>
              </Card>
            </div>
          )}
        </div>
      </main>
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      {draft && (
        <Modal title={draft.id ? 'Edit entry' : 'New entry'} close={close}>
          {alert}
          <Editor
            draft={draft}
            rows={rows}
            commit={commit}
            remove={remove}
            busy={busy}
            live={live}
            calendarConnected={calendar.connected}
          />
        </Modal>
      )}
      {layout && (
        <Modal title="Customize overview" close={close}>
          {alert}
          <p>Choose and reorder your dashboard panels.</p>
          {[...layout, ...widgets.filter((w) => !layout.includes(w))].map((w, i) => (
            <div key={w} className="row setting">
              <label className="inline">
                <input
                  type="checkbox"
                  checked={layout.includes(w)}
                  onChange={(e) =>
                    customize(e.target.checked ? [...layout, w] : layout.filter((k) => k !== w))
                  }
                />
                {w}
              </label>
              {layout.includes(w) && (
                <div className="inline">
                  {[-1, 1].map((n) => (
                    <button
                      key={n}
                      disabled={!layout[i + n]}
                      aria-label={n === -1 ? 'Up' : 'Down'}
                      onClick={() => {
                        const next = layout.filter((k) => k !== w)
                        next.splice(i + n, 0, w)
                        customize(next)
                      }}
                    >
                      {n < 0 ? <ArrowUp size={16} /> : <ArrowDown size={16} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          <button className="primary" disabled={busy} onClick={() => persist({ ...data, layout })}>
            Save layout
          </button>
        </Modal>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
