import { useState, type ReactNode } from 'react'
import {
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  CheckCheck,
  ChevronRight,
  ClipboardList,
  Droplets,
  Dumbbell,
  Footprints,
  GraduationCap,
  Handshake,
  HeartPulse,
  House,
  LayoutGrid,
  Lightbulb,
  ListFilter,
  MessageSquare,
  Moon,
  NotebookPen,
  Plus,
  Plane,
  Rocket,
  Sun,
  Target,
  Trophy,
  Users,
  Utensils,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import {
  Card,
  EntryList,
  Goals,
  Habits,
  Records,
  Sections,
  Tiles,
  icons,
  type Interactive,
  type Tile,
} from './dashboard'
import {
  agenda,
  freeTimeKinds,
  freeTimeMinutes,
  homeTasks,
  kindLabels,
  peopleEvents,
  pretty,
  ratio,
  rupees,
  stats,
  studyHours,
  total,
  type Area,
  type Entry,
  type Kind,
} from './model'

type Channel = Exclude<Area, 'Finance'>
type Group = { name: string; icon: LucideIcon; kinds: readonly Kind[] }
const groups: Record<Channel, Group[]> = {
  Business: [
    {
      name: 'Product',
      icon: Rocket,
      kinds: ['Idea', 'Prototype', 'Pilot', 'Milestone', 'Product launch'],
    },
    { name: 'Customers', icon: Users, kinds: ['Lead', 'Interview', 'Customer', 'Customer feedback'] },
    { name: 'Money', icon: Wallet, kinds: ['Revenue', 'Cost'] },
  ],
  Health: [
    { name: 'Nutrition', icon: Utensils, kinds: ['Meal', 'Water'] },
    { name: 'Movement', icon: Dumbbell, kinds: ['Workout', 'Steps'] },
    {
      name: 'Wellness',
      icon: HeartPulse,
      kinds: ['Weight', 'Body measurement', 'Sleep', 'Appointment', 'Habit'],
    },
  ],
  Professional: [
    { name: 'Skills', icon: Trophy, kinds: ['Practice', 'Certification', 'Achievement'] },
    {
      name: 'Work',
      icon: BriefcaseBusiness,
      kinds: ['Project', 'Meeting', 'Networking', 'Publication'],
    },
    { name: 'Job search', icon: Handshake, kinds: ['Application', 'Job interview'] },
  ],
  Academic: [
    { name: 'Study', icon: BookOpen, kinds: ['Study', 'Revision', 'Lecture', 'Course'] },
    { name: 'Deadlines', icon: CalendarDays, kinds: ['Assignment', 'Exam', 'Quiz', 'Project'] },
    { name: 'Grades', icon: GraduationCap, kinds: ['Grade'] },
  ],
  Personal: [
    { name: 'Home', icon: House, kinds: homeTasks },
    { name: 'People', icon: Users, kinds: peopleEvents },
    { name: 'Free time', icon: Sun, kinds: [...freeTimeKinds, 'Trip'] },
  ],
}
const shortcuts: Record<Channel, Kind[]> = {
  Business: ['Lead', 'Interview', 'Pilot', 'Customer'],
  Health: ['Meal', 'Water', 'Workout', 'Weight', 'Sleep'],
  Professional: ['Practice', 'Application', 'Job interview', 'Publication'],
  Academic: ['Study', 'Revision', 'Assignment', 'Exam'],
  Personal: ['Errand', 'Chore', 'Catch-up', 'Hobby', 'Reading'],
}
const number = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 })
const activityColors = ['#a6f3c4', '#a5c9ff', '#ffc981']
const quantity = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'}`
type Props = Interactive & {
  area: Channel
  scoped: Entry[]
  list: Entry[]
  quick: (k: Kind) => void
  tools: ReactNode
  children: ReactNode
  all: boolean
  toggle: (value: boolean) => void
}

function BarList({
  title,
  values,
  unit = '',
  money = false,
}: {
  title: string
  values: [string, number][]
  unit?: string
  money?: boolean
}) {
  const max = Math.max(1, ...values.map(([, value]) => value))
  return (
    <Card title={title}>
      <div className="fin-lines">
        {values.map(([label, n]) => (
          <div key={label}>
            <div className="row">
              <span>{label}</span>
              <b>{money ? rupees(n) : `${number(n)}${unit}`}</b>
            </div>
            <progress aria-label={label} value={n} max={max} />
          </div>
        ))}
      </div>
    </Card>
  )
}

function WeightHistory({ rows, edit }: { rows: Entry[]; edit: Props['edit'] }) {
  const weights = rows.filter((r) => r.kind === 'Weight').sort((a, b) => a.date.localeCompare(b.date))
  const latest = weights.at(-1)
  const recent = weights.slice(-7)
  const max = Math.max(1, ...recent.map((r) => r.amount))
  return (
    <Card title="Weight" action={latest && <b>{number(latest.amount)} kg</b>}>
      {latest ? (
        <>
          <div className="trend">
            {recent.map((r) => (
              <button
                key={r.id}
                onClick={() => edit(r)}
                title={`${pretty(r.date)} · ${number(r.amount)} kg`}
              >
                <b>{number(r.amount)}</b>
                <i style={{ height: `${ratio(r.amount, max) * 0.7}%` }} />
                <small>{pretty(r.date)}</small>
              </button>
            ))}
          </div>
          <small>
            {weights.length > 1
              ? `${number(latest.amount - weights[0]!.amount)} kg since ${pretty(weights[0]!.date)}`
              : `Logged ${pretty(latest.date)}`}
          </small>
        </>
      ) : (
        <p>No weigh-ins yet.</p>
      )}
    </Card>
  )
}

export function AreaView(props: Props) {
  const { area, scoped, list, quick, tools, children, all, toggle, date, period, edit } = props
  const [view, select] = useState('Summary')
  const group = groups[area].find((g) => g.name === view)
  const summary = view === 'Summary'
  const { current, goals, span } = stats(scoped, date, period)
  const { open, done } = agenda(scoped, date, period)
  const count = (kind: Kind) => current.filter((r) => r.kind === kind).length
  const amount = (kind: Kind) => total(current, kind)
  const avg = (kind: Kind, unit: string) =>
    count(kind) ? `${number(amount(kind) / count(kind))}${unit}` : '—'
  const jump = (kind: Kind) => () =>
    select(groups[area].find((g) => g.kinds.includes(kind))?.name ?? 'Records')
  const value = (kind: Kind, unit: string) => `${number(amount(kind))}${unit}`
  const net = amount('Revenue') - amount('Cost')
  const idea = scoped.find((r) => r.kind === 'Idea')
  const Icon = icons[area]
  const headline: Record<Channel, [string, string, string]> = {
    Business: [
      'Revenue less costs',
      rupees(net),
      `${rupees(amount('Revenue'))} revenue · ${rupees(amount('Cost'))} costs`,
    ],
    Health: [
      'Active time',
      value('Workout', ' min'),
      `${quantity(count('Workout'), 'workout')} · ${value('Steps', ' steps')}`,
    ],
    Professional: [
      'Practice time',
      value('Practice', ' min'),
      `${quantity(count('Practice'), 'session')} · ${quantity(count('Achievement'), 'achievement')}`,
    ],
    Academic: [
      'Study time',
      `${number(studyHours(current))} h`,
      `${value('Study', ' h')} study · ${value('Revision', ' h')} revision`,
    ],
    Personal: [
      'Free time logged',
      `${number(freeTimeMinutes(current))} min`,
      freeTimeKinds.map((kind) => `${kind} ${value(kind, ' min')}`).join(' · '),
    ],
  }
  const [label, main, detail] = headline[area]
  const tiles: Record<Channel, Tile[]> = {
    Business: [
      ['Leads', count('Lead'), Users, jump('Lead')],
      ['Interviews', count('Interview'), MessageSquare, jump('Interview')],
      ['Pilots', count('Pilot'), Rocket, jump('Pilot')],
      ['Customers', count('Customer'), Handshake, jump('Customer')],
    ],
    Health: [
      ['Calories', value('Meal', ' kcal'), Utensils, jump('Meal')],
      ['Water', value('Water', ' ml'), Droplets, jump('Water')],
      ['Steps', value('Steps', ''), Footprints, jump('Steps')],
      ['Avg. sleep', avg('Sleep', ' h'), Moon, jump('Sleep')],
    ],
    Professional: [
      ['Projects', count('Project'), BriefcaseBusiness, jump('Project')],
      ['Applications', count('Application'), ClipboardList, jump('Application')],
      ['Interviews', count('Job interview'), Handshake, jump('Job interview')],
      ['Certifications', count('Certification'), Trophy, jump('Certification')],
    ],
    Academic: [
      ['Lectures', count('Lecture'), BookOpen, jump('Lecture')],
      ['Assignments', count('Assignment'), NotebookPen, jump('Assignment')],
      ['Exams', count('Exam'), CalendarDays, jump('Exam')],
      ['Avg. grade', avg('Grade', '%'), GraduationCap, jump('Grade')],
    ],
    Personal: [
      ['Errands', count('Errand'), ClipboardList, jump('Errand')],
      ['Chores', count('Chore'), House, jump('Chore')],
      ['Catch-ups', count('Catch-up'), Users, jump('Catch-up')],
      ['Trips', count('Trip'), Plane, jump('Trip')],
    ],
  }
  const sections = groups[area]
  const actions =
    group?.kinds.filter((k) => k !== 'Idea') ??
    (view === 'Goals' ? (['Task'] as const) : shortcuts[area])
  const filtered = group
    ? list.filter((r) => group.kinds.includes(r.kind))
    : view === 'Goals'
      ? list.filter((r) => ['Task', 'Goal', 'Plan', 'Review', 'Habit'].includes(r.kind))
      : list
  const weights = <WeightHistory rows={scoped.filter((r) => r.date <= span.end)} edit={edit} />
  const progress = (
    <Goals
      goals={goals}
      edit={edit}
      action={
        <button className="link" onClick={() => quick('Goal')}>
          + Goal
        </button>
      }
    />
  )
  const activity = sections.map((g) => ({
    ...g,
    count: current.filter((r) => g.kinds.includes(r.kind)).length,
  }))
  const latest = [...current]
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 4)
  const chart =
    area === 'Business' ? (
      <BarList
        title="Customer activity"
        values={[
          ['Leads', count('Lead')],
          ['Interviews', count('Interview')],
          ['Pilots', count('Pilot')],
          ['Customers', count('Customer')],
          ['Feedback', count('Customer feedback')],
        ]}
      />
    ) : area === 'Health' ? (
      weights
    ) : area === 'Professional' ? (
      <BarList
        title="Career activity"
        values={[
          ['Practice sessions', count('Practice')],
          ['Meetings', count('Meeting')],
          ['Networking', count('Networking')],
          ['Publications', count('Publication')],
          ['Achievements', count('Achievement')],
        ]}
      />
    ) : area === 'Personal' ? (
      <BarList
        title="Free time breakdown"
        values={freeTimeKinds.map((kind) => [kind, amount(kind)])}
        unit=" min"
      />
    ) : (
      <BarList
        title="Study breakdown"
        values={[
          ['Study', amount('Study')],
          ['Revision', amount('Revision')],
        ]}
        unit=" h"
      />
    )
  return (
    <>
      <Sections
        name={area}
        selected={view}
        select={select}
        items={[
          ['Summary', LayoutGrid],
          ...sections.map((g) => [g.name, g.icon] as const),
          ['Goals', Target],
          ['Records', ListFilter],
        ]}
      />
      <div className="row wrap fin-actions">
        <div className="inline wrap">
          {actions.map((k) => (
            <button key={k} className="secondary" onClick={() => quick(k)} disabled={props.busy}>
              <Plus size={14} />
              {kindLabels[k] ?? k}
            </button>
          ))}
        </div>
        <div className="inline">{tools}</div>
      </div>
      {children}
      {summary ? (
        <>
          <div className="widgets panel-pair">
            <section className="wealth spotlight">
              <div className="row">
                <span className="inline">
                  <Icon size={19} />
                  {label}
                </span>
                {idea ? (
                  <button className="inline" onClick={() => edit(idea)}>
                    <Lightbulb size={15} />
                    {idea.category || 'Edit idea'} <ChevronRight size={14} />
                  </button>
                ) : (
                  <small>{period}</small>
                )}
              </div>
              <strong>{main}</strong>
              <small>{detail}</small>
              <div className="activity-menu">
                <div className="asset-bar" aria-hidden="true">
                  {activity.map(
                    ({ name, count }, i) =>
                      count > 0 && (
                        <i key={name} style={{ flex: count, background: activityColors[i] }} />
                      ),
                  )}
                </div>
                <div className="assets">
                  {activity.map(({ name, count }, i) => (
                    <button key={name} onClick={() => select(name)}>
                      <small>
                        <i style={{ background: activityColors[i] }} />
                        {name}
                      </small>
                      <b>
                        {count} {count === 1 ? 'entry' : 'entries'}
                      </b>
                    </button>
                  ))}
                </div>
              </div>
            </section>
            <Card
              title="Up next"
              action={
                <button className="link" onClick={() => quick('Task')}>
                  <Plus size={15} /> Task
                </button>
              }
            >
              <div className="row habit-total">
                <small>
                  {done} done · {open.length} open
                </small>
                <CheckCheck size={17} />
              </div>
              <progress aria-label="Tasks done" max={done + open.length || 1} value={done} />
              <EntryList {...props} rows={open.slice(0, 3)} empty="No open tasks." />
              {open.length > 3 && (
                <button className="link" onClick={() => select('Goals')}>
                  All open tasks <ChevronRight size={14} />
                </button>
              )}
            </Card>
          </div>
          <Tiles items={tiles[area]} />
          <div className="widgets panel-pair">
            {chart}
            {progress}
          </div>
          <Card
            title="Recent entries"
            action={
              <button className="link" onClick={() => select('Records')}>
                View all <ChevronRight size={14} />
              </button>
            }
          >
            <EntryList {...props} rows={latest} />
          </Card>
        </>
      ) : (
        <>
          {view === 'Goals' && (
            <div className="widgets panel-pair">
              {progress}
              <Card title="Open tasks">
                <EntryList {...props} rows={open} empty="No open tasks." />
              </Card>
            </div>
          )}
          {view === 'Wellness' && (
            <div className="widgets panel-pair">
              {weights}
              <Habits {...props} data={{ ...props.data, rows: scoped }} />
            </div>
          )}
          {view === 'Money' && (
            <BarList
              title="Revenue & costs"
              values={[
                ['Revenue', amount('Revenue')],
                ['Costs', amount('Cost')],
              ]}
              money
            />
          )}
          {view === 'Goals' && area === 'Personal' && (
            <Habits {...props} data={{ ...props.data, rows: scoped }} habitArea={area} />
          )}
          {['Customers', 'Study', 'Skills', 'Free time'].includes(view) && chart}
          <Card
            title={view === 'Goals' ? 'Goals & plans' : view}
            action={
              <button className="link" aria-pressed={all} onClick={() => toggle(!all)}>
                {all ? 'Use period' : 'All dates'}
              </button>
            }
          >
            <Records key={`${view}:${all}:${date}:${period}`} {...props} rows={filtered} />
          </Card>
        </>
      )}
    </>
  )
}
