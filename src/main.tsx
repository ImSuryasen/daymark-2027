import { Suspense, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Download,
  Eye,
  EyeOff,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Mail,
  MailCheck,
  Menu,
  Plus,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react'
import {
  areas,
  empty,
  kinds,
  noteLimit,
  overviewLayout,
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
  type Notes,
  type Period,
  type Reflection,
} from './model'
import { Dashboard, icons, labels, Card } from './dashboard'
import { Planner, Channel } from './workspace'
import { Editor, NotesEditor } from './editor'
import {
  db,
  download,
  explain,
  financeCSV,
  load,
  readFinance,
  requestVerification,
  save,
  type Snapshot,
} from './storage'
import { useCalendar } from './calendar'
import { references } from './ledger'
import { pendingTodo } from './todo'
import './style.css'
import './workspace.css'
import './motion.css'

type Page = Area | 'Overview' | 'Planner' | 'Settings'
const defaults: Record<Page, Period> = {
  Overview: 'Week',
  Planner: 'Week',
  Business: 'Month',
  Health: 'Day',
  Professional: 'Month',
  Academic: 'Month',
  Personal: 'Week',
  Finance: 'Month',
  Settings: 'Week',
}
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
      aria-label={title}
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
function ReflectionDialog({
  target: { date, kind },
  data,
  save,
  close,
  busy,
  live,
  alert,
}: {
  target: Reflection
  data: Data
  save: (next: Data) => Promise<boolean>
  close: () => void
  busy: boolean
  live: boolean
  alert: ReactNode
}) {
  const original = data.reflections[date]?.[kind]
  const [value, setValue] = useState<Notes>(original ?? { notes: '' })
  const [saved, setSaved] = useState(value)
  const changed = saved !== value
  function dismiss() {
    if (!busy && (!changed || confirm('Discard unsaved changes?'))) close()
  }
  async function store() {
    const reflections = { ...data.reflections }
    const day = { ...reflections[date] }
    if (value.notes.trim()) day[kind] = value
    else {
      if (!confirm(`Remove this ${kind.toLowerCase()}?`)) return
      delete day[kind]
    }
    if (Object.keys(day).length) reflections[date] = day
    else delete reflections[date]
    if (await save({ ...data, reflections })) setSaved(value)
  }
  return (
    <Modal title={`${kind} · ${periodName(date, 'Day')}`} close={dismiss}>
      {alert}
      <div className="form entry-form writing">
        <Suspense fallback={<small className="full">Loading notes…</small>}>
          <NotesEditor value={value} onChange={setValue} />
        </Suspense>
        <div className="full row wrap">
          <small role="status">
            {changed
              ? 'Unsaved changes'
              : original
                ? live
                  ? 'Saved'
                  : 'Saved in preview'
                : 'Private to you'}
          </small>
          <div className="inline">
            <button className="secondary" disabled={busy} onClick={dismiss}>
              Close
            </button>
            <button
              className="primary"
              disabled={
                busy || !changed || value.notes.length > noteLimit || (!original && !value.notes.trim())
              }
              onClick={store}
            >
              {busy ? 'Saving…' : original && !value.notes.trim() ? 'Remove' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
function PasswordField({ label, ...input }: { label: string } & ComponentProps<'input'>) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const action = `${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`
  return (
    <div className="password-field">
      <label htmlFor={id}>
        {label}
        {input.minLength && ` (${input.minLength}+ characters)`}
      </label>
      <div className="auth-input">
        <LockKeyhole size={17} />
        <input
          {...input}
          id={id}
          required
          type={visible ? 'text' : 'password'}
          spellCheck={false}
          autoCapitalize="none"
        />
        <button
          type="button"
          disabled={input.disabled}
          aria-label={action}
          title={action}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  )
}

function AccountAccess() {
  const [mode, setMode] = useState<'signin' | 'signup' | 'verify' | 'resend'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, report] = useState(() => {
    const params = new URLSearchParams(location.hash.slice(1))
    return params.has('error') || params.has('error_code')
      ? 'This link may have expired or already been used. Try signing in first. If you still need verification, request a new link.'
      : ''
  })
  const [pending, wait] = useState(false)
  const [retry, setRetry] = useState<{ email: string; after: number }>()
  const [now, setNow] = useState(Date.now)
  const signup = mode === 'signup'
  const verifying = mode === 'verify'
  const resend = verifying || mode === 'resend'
  const address = email.trim()
  const seconds =
    retry && retry.email === address.toLowerCase() ? Math.ceil((retry.after - now) / 1000) : 0
  const coolingDown = (resend || signup) && seconds > 0

  useEffect(() => {
    if (!retry) return
    const id = setInterval(() => {
      const time = Date.now()
      setNow(time)
      if (time >= retry.after) setRetry(undefined)
    }, 1000)
    return () => clearInterval(id)
  }, [retry])

  function startCooldown() {
    const time = Date.now()
    setNow(time)
    setRetry({ email: address.toLowerCase(), after: time + 60_000 })
  }

  function switchMode(next: typeof mode) {
    setMode(next)
    setPassword('')
    setConfirmation('')
    report('')
  }

  return (
    <main className="auth-scene">
      <form
        className="auth-card stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!db || pending || coolingDown) return
          if (signup && password !== confirmation) {
            report('Passwords do not match.')
            return
          }
          wait(true)
          report('')
          try {
            if (signup || resend) {
              const { error } = await requestVerification(
                db.auth,
                signup ? { email: address, password } : { type: 'signup', email: address },
              )
              if (error?.status === 429) {
                startCooldown()
                report(`Please wait before requesting another email. ${error.message}`)
                return
              }
              if (error) throw error
              startCooldown()
              switchMode('verify')
            } else {
              const { error } = await db.auth.signInWithPassword({ email: address, password })
              if (error?.code === 'email_not_confirmed') switchMode('verify')
              else if (error) throw error
            }
          } catch (err) {
            report(explain(err))
          } finally {
            wait(false)
          }
        }}
      >
        {logo}
        {verifying ? (
          <div className="verification" role="status">
            <MailCheck size={30} />
            <h2>Check your email</h2>
            <p>
              If <b>{address}</b> still needs verification, open the newest link in your inbox or spam
              folder.
            </p>
            <small>
              Already clicked the link? Try signing in. Verified accounts won’t get another email.
            </small>
          </div>
        ) : (
          <>
            <h2>{resend ? 'Request a new link' : signup ? 'Create your planner' : 'Welcome back'}</h2>
            <div className="segmented" role="group" aria-label="Account access">
              <button
                type="button"
                disabled={pending}
                aria-pressed={mode === 'signin'}
                onClick={() => switchMode('signin')}
              >
                Sign in
              </button>
              <button
                type="button"
                disabled={pending}
                aria-pressed={signup}
                onClick={() => switchMode('signup')}
              >
                Sign up
              </button>
            </div>
            {resend && <small>Use your signup email. Already verified? Sign in instead.</small>}
            <label>
              Email
              <span className="auth-input">
                <Mail size={17} />
                <input
                  required
                  disabled={pending}
                  autoComplete="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </span>
            </label>
            {!resend && (
              <PasswordField
                key={mode}
                label="Password"
                disabled={pending}
                minLength={signup ? 8 : undefined}
                autoComplete={signup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            )}
            {signup && (
              <>
                <PasswordField
                  label="Confirm password"
                  disabled={pending}
                  autoComplete="new-password"
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                />
                <small>
                  Verify your email to start. Daymark’s owner will receive your email address and signup
                  time, not your planner entries.
                </small>
              </>
            )}
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="primary" disabled={pending || coolingDown}>
          {pending
            ? 'Please wait…'
            : coolingDown
              ? `${signup ? 'Try again' : 'Resend'} in ${seconds}s`
              : resend
                ? 'Resend verification email'
                : signup
                  ? 'Create account'
                  : 'Sign in'}
          {!pending && !coolingDown && !resend && <ArrowRight size={17} />}
        </button>
        <div className="auth-links">
          {verifying && (
            <button
              className="link"
              type="button"
              disabled={pending}
              onClick={() => switchMode('signin')}
            >
              Back to sign in
            </button>
          )}
          {mode === 'signin' && (
            <button
              className="link"
              type="button"
              disabled={pending}
              onClick={() => switchMode('resend')}
            >
              Resend verification email
            </button>
          )}
          <a className="link" href="./privacy.html">
            <ShieldCheck size={15} /> Privacy policy
          </a>
        </div>
      </form>
    </main>
  )
}
function App() {
  const [owner, setOwner] = useState<string | null | undefined>(db ? undefined : null)
  useEffect(() => {
    if (db) {
      const { data } = db.auth.onAuthStateChange((event, session) => {
        setOwner(session?.user.id ?? null)
        if (event === 'SIGNED_OUT')
          void import('./microsoft')
            .then((m) => m.disconnect())
            .catch((e) => console.error('Microsoft sign-out failed', explain(e)))
      })
      return () => data.subscription.unsubscribe()
    }
  }, [])
  if (owner === undefined) return <p>Opening your workspace…</p>
  if (!owner && db) return <AccountAccess />
  return <Shell key={owner ?? 'preview'} owner={owner} />
}
function Shell({ owner }: { owner: string | null }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(() =>
    owner ? null : { data: empty(), revision: 0 },
  )
  const [page, setPage] = useState<Page>(() =>
    location.search.includes('state=') ? 'Settings' : 'Overview',
  )
  const calendar = useCalendar(owner, snapshot?.data.rows)
  const [views, setViews] = useState<Partial<Record<Page, { date: string; period: Period }>>>({})
  const { date, period } = views[page] ?? { date: startDate(), period: defaults[page] }
  const setDate = (next: string) => setViews((v) => ({ ...v, [page]: { date: next, period } }))
  const setPeriod = (next: Period) => setViews((v) => ({ ...v, [page]: { date, period: next } }))
  const [drawer, menu] = useState(false)
  const [draft, edit] = useState<Draft>()
  const [reflection, reflect] = useState<Reflection>()
  const [layout, customize] = useState<Data['layout']>()
  const [project, select] = useState('')
  const [busy, wait] = useState(false)
  const [error, report] = useState('')
  const [notice, notify] = useState('')
  const [todoAccount, setTodoAccount] = useState<string | null>(null)
  const [todoError, setTodoError] = useState('')
  useEffect(() => {
    if (!owner) return
    let active = true
    void import('./microsoft')
      .then((ms) => ms.accountName(owner))
      .then((account) => {
        if (active) setTodoAccount(account)
      })
      .catch((err) => {
        if (active) setTodoError(explain(err))
      })
    return () => {
      active = false
    }
  }, [owner])
  async function syncTodo(base: Snapshot, pull: boolean) {
    if (!owner) return
    setTodoError('')
    try {
      const updated = await (await import('./microsoft')).sync(owner, base.data.rows, pull)
      if (updated !== base.data.rows)
        setSnapshot(await save(owner, base.revision, { ...base.data, rows: updated }))
      if (pull) notify('Microsoft To Do synced')
    } catch (err) {
      setTodoError(`Microsoft To Do sync paused. ${explain(err)}`)
    }
  }
  useEffect(() => {
    if (!owner || busy || draft || layout || reflection) return
    let active = true
    const refresh = async (pull = false) => {
      if (pull) wait(true)
      try {
        const next = await load(owner)
        if (active || pull) setSnapshot((old) => (old && old.revision >= next.revision ? old : next))
        if (pull && next.data.rows.some((r) => r.todo)) await syncTodo(next, true)
      } catch (err) {
        if (active || pull) report(`Unable to load planner: ${explain(err)}`)
      } finally {
        if (pull) wait(false)
      }
    }
    void refresh()
    const onFocus = () => void refresh(!!todoAccount)
    window.addEventListener('focus', onFocus)
    return () => {
      active = false
      window.removeEventListener('focus', onFocus)
    }
  }, [owner, busy, draft, layout, reflection, todoAccount])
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
  const pending = rows.filter(pendingTodo).length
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
  async function persist(next: Data, message = 'Saved', send = true) {
    if (busy) return false
    wait(true)
    report('')
    try {
      const checked = schema.parse(next)
      const previous = new Map(rows.map((row) => [row.id, row]))
      const sendTodo = owner && send && next.rows.some((r) => pendingTodo(r) && previous.get(r.id) !== r)
      let connected = !!todoAccount
      if (owner && sendTodo && !connected) {
        try {
          const account = await (await import('./microsoft')).signIn(owner)
          setTodoAccount(account)
          connected = true
        } catch (err) {
          setTodoError(
            `Microsoft sign-in did not finish. Sign in to send pending entries. ${explain(err)}`,
          )
        }
      }
      const result = owner
        ? await save(owner, revision, checked)
        : { data: checked, revision: revision + 1 }
      setSnapshot(result)
      close()
      notify(owner ? message : 'Updated in preview only')
      if (sendTodo && connected) await syncTodo(result, false)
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
  async function microsoft(action: 'login' | 'sync' | 'disconnect') {
    if (!owner || busy) return
    wait(true)
    setTodoError('')
    try {
      const ms = await import('./microsoft')
      if (action === 'disconnect') {
        await ms.disconnect()
        setTodoAccount(null)
        return
      }
      if (action === 'login') setTodoAccount(await ms.signIn(owner))
      if (!draft) {
        const latest = await load(owner)
        setSnapshot(latest)
        await syncTodo(latest, true)
      }
    } catch (err) {
      setTodoError(explain(err))
    } finally {
      wait(false)
    }
  }
  async function transfer(action: 'push' | 'pull') {
    if (!owner || busy) return
    if (
      !confirm(
        action === 'push'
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
        await ms.drive(owner, financeCSV(rows))
        notify('Uploaded to OneDrive')
      }
      if (action === 'pull') {
        const replacement = readFinance(await ms.drive(owner)).map((r) => {
          const original = rows.find(
            (old) => old.id === r.id && old.area === 'Finance' && old.kind === r.kind,
          )
          return {
            ...r,
            calendar: original?.calendar,
            todo: original?.todo,
            remote: original?.remote,
            synced: original?.synced,
            syncedDone: original?.syncedDone,
            dirty: !!original?.todo,
          }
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
    } catch (err) {
      report(explain(err))
    } finally {
      wait(false)
    }
  }
  const area = page === 'Overview' || page === 'Planner' || page === 'Settings' ? undefined : page
  function addEntry() {
    const selectedArea = area ?? 'Finance'
    const kind =
      page === 'Planner'
        ? 'Task'
        : selectedArea === 'Business' && project
          ? 'Lead'
          : selectedArea === 'Finance' &&
              !rows.some((r) => (r.kind === 'Account' || r.kind === 'Card') && !r.archived)
            ? 'Account'
            : kinds[selectedArea][0]
    edit({
      area: selectedArea,
      kind,
      title: '',
      date,
      project: selectedArea === 'Business' ? project || undefined : undefined,
    })
  }
  const change = (r: Entry) => commit([{ ...r, dirty: !!r.todo }])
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
      <button
        key={p}
        aria-current={p === page ? 'page' : undefined}
        className={p === page ? 'active' : ''}
        onClick={() => go(p)}
      >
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
            <span>27</span>
            <div>
              <b>{live ? 'My workspace' : 'Local preview'}</b>
              <small>{live ? 'Supabase · Private' : 'Preview · Not saved'}</small>
            </div>
            {db && (
              <button
                aria-label="Sign out"
                onClick={async () => {
                  const result = await db?.auth.signOut()
                  if (result?.error) report(result.error.message)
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
              {busy ? 'Saving…' : live ? 'Cloud workspace' : 'Local preview'}
            </button>
            <button className="primary" disabled={busy} onClick={addEntry}>
              <Plus size={17} /> Add entry
            </button>
          </div>
        </header>
        <div className="body">
          <div className="row heading wrap">
            <h1 key={page}>{titles[page]}</h1>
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
                {date !== startDate() && (
                  <button className="link" onClick={() => setDate(startDate())}>
                    Today
                  </button>
                )}
                {page === 'Overview' && (
                  <button
                    className="secondary"
                    aria-label="Customize overview"
                    onClick={() => customize(overviewLayout(data))}
                  >
                    <SlidersHorizontal size={16} />
                  </button>
                )}
              </div>
            )}
          </div>
          {!draft && !layout && !reflection && alert}
          {live && !draft && page !== 'Settings' && !busy && (todoError || pending > 0) && (
            <div className="row error wrap" role="alert">
              <span>{todoError || `${pending} entries waiting for Microsoft To Do`}</span>
              <button className="link" onClick={() => go('Settings')}>
                To Do settings
              </button>
            </div>
          )}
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
          {page === 'Overview' && <Dashboard {...props} />}
          {page === 'Planner' && <Planner {...props} reflect={reflect} setDate={setDate} />}
          {area && <Channel key={area} {...props} area={area} project={project} select={select} />}
          {page === 'Settings' && (
            <div className="stack">
              <Card title={live ? 'Private workspace' : 'Local preview'}>
                <p>
                  {live
                    ? 'Saved to Supabase after each change. Refocus the window to load changes from another device.'
                    : 'Changes reset on refresh. Configure Supabase to save your entries.'}
                </p>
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
                              if (await persist(next, 'Planner imported', false)) go('Overview')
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
                    Privacy policy
                  </a>
                </div>
              </Card>
              <Card
                title="Microsoft To Do"
                action={<span className="tag">{todoAccount ? 'Connected' : 'Not connected'}</span>}
              >
                <p>
                  {todoAccount && <b>{todoAccount} · </b>}
                  Checked entries go to your personal account’s built-in Tasks list, including notes,
                  amounts and other entry details. New entries are checked by default. Unchecking or
                  deleting leaves the Microsoft copy in place.
                </p>
                <p>
                  {pending} pending · Return to this tab or sync to refresh linked completions. Unrelated
                  tasks are not imported.
                </p>
                {todoError && (
                  <p className="error" role="alert">
                    {todoError}
                  </p>
                )}
                <div className="inline wrap">
                  {(!todoAccount || todoError) && (
                    <button
                      className="primary"
                      disabled={!live || busy}
                      onClick={() => microsoft('login')}
                    >
                      Sign in to Microsoft To Do
                    </button>
                  )}
                  {todoAccount && (
                    <>
                      <button className="secondary" disabled={busy} onClick={() => microsoft('sync')}>
                        Sync To Do
                      </button>
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={() => microsoft('disconnect')}
                      >
                        Disconnect To Do
                      </button>
                    </>
                  )}
                </div>
              </Card>
              <Card title="Microsoft OneDrive">
                <div className="inline wrap">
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
      {reflection && (
        <ReflectionDialog
          target={reflection}
          data={data}
          busy={busy}
          live={live}
          alert={alert}
          close={() => reflect(undefined)}
          save={(next) => persist(next, 'Reflection saved', false)}
        />
      )}
      {draft && (
        <Modal title={draft.id ? 'Edit entry' : 'New entry'} close={close}>
          {alert}
          {todoError && (
            <p className="error" role="alert">
              {todoError}
            </p>
          )}
          <Editor
            draft={draft}
            rows={rows}
            commit={commit}
            remove={remove}
            busy={busy}
            live={live}
            calendarConnected={calendar.connected}
            todoAccount={todoAccount}
            connectTodo={() => void microsoft('login')}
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
          <button
            className="primary"
            disabled={busy}
            onClick={() => persist({ ...data, layout, customLayout: true })}
          >
            Save layout
          </button>
        </Modal>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
