import { z } from 'zod'
import { money, validateLinks } from './ledger'

export const areas = ['Finance', 'Business', 'Health', 'Professional', 'Academic', 'Personal'] as const
export type Area = (typeof areas)[number]
export const periods = ['Day', 'Week', 'Month', 'Year'] as const
export type Period = (typeof periods)[number]
const planning = ['Task', 'Goal', 'Habit', 'Plan', 'Review', 'Metric', 'Note'] as const
export const planningKinds = {
  Finance: ['Goal', 'Task', 'Plan', 'Review'],
  Business: ['Task', 'Goal', 'Metric'],
  Health: ['Habit', 'Goal', 'Task'],
  Professional: ['Task', 'Goal', 'Note'],
  Academic: ['Task', 'Goal', 'Plan'],
  Personal: ['Task', 'Goal', 'Habit', 'Plan', 'Review', 'Note'],
} as const satisfies Record<Area, readonly (typeof planning)[number][]>
export const homeTasks = ['Errand', 'Chore', 'Shopping list', 'Home maintenance'] as const
export const peopleEvents = ['Family time', 'Catch-up', 'Birthday', 'Anniversary'] as const
export const freeTimeKinds = ['Hobby', 'Reading', 'Self-care'] as const
export const kinds = {
  Finance: [
    'Expense',
    'Income',
    'Refund',
    'Transfer',
    'Settlement',
    'Bill',
    'Subscription',
    'Investment',
    'Sale',
    'Saving',
    'Reserve',
    'Budget',
    'Holding',
    'Account',
    'Card',
  ],
  Business: [
    'Idea',
    'Lead',
    'Interview',
    'Prototype',
    'Pilot',
    'Milestone',
    'Product launch',
    'Customer',
    'Customer feedback',
    'Revenue',
    'Cost',
  ],
  Health: ['Meal', 'Water', 'Weight', 'Body measurement', 'Steps', 'Sleep', 'Workout', 'Appointment'],
  Professional: [
    'Practice',
    'Project',
    'Meeting',
    'Application',
    'Job interview',
    'Certification',
    'Networking',
    'Publication',
    'Achievement',
  ],
  Academic: ['Study', 'Course', 'Lecture', 'Revision', 'Assignment', 'Quiz', 'Exam', 'Grade', 'Project'],
  Personal: [...homeTasks, ...peopleEvents, ...freeTimeKinds, 'Trip'],
} as const
const kind = z.enum([
  ...planning,
  ...kinds.Finance,
  ...kinds.Business,
  ...kinds.Health,
  ...kinds.Professional,
  ...kinds.Academic,
  ...kinds.Personal,
])
export type Kind = z.infer<typeof kind>
export const options = (area: Area): readonly Kind[] => [...kinds[area], ...planningKinds[area]]
export const kindLabels: Partial<Record<Kind, string>> = {
  Investment: 'Buy / SIP',
  Settlement: 'Card payment',
  Reserve: 'Reserve transfer',
  Saving: 'Savings transfer',
  Sale: 'Sell',
  Account: 'Bank account',
  Card: 'Credit card',
  Bill: 'Scheduled bill',
  Interview: 'Customer interview',
  Water: 'Water intake',
  Revision: 'Revision session',
}
export const isBillReminder = (k: Kind) => k === 'Bill' || k === 'Subscription'
export const isScheduledEvent = (k: Kind) =>
  [
    'Product launch',
    'Appointment',
    'Job interview',
    'Meeting',
    'Lecture',
    ...peopleEvents,
    'Trip',
  ].includes(k)
export const actionable = (r: { kind: Kind }) =>
  isScheduledEvent(r.kind) ||
  isBillReminder(r.kind) ||
  ['Task', 'Assignment', 'Exam', 'Quiz', 'Milestone', ...homeTasks].includes(r.kind)
export const stages = [
  'Discovery',
  'Validation',
  'Prototype',
  'Execution',
  'Pilot',
  'Adoption',
  'Maintenance',
  'Review',
]
export const units: Partial<Record<Kind, string>> = {
  Income: '₹',
  Expense: '₹',
  Refund: '₹',
  Transfer: '₹',
  Sale: '₹',
  Settlement: '₹',
  Reserve: '₹',
  Saving: '₹',
  Investment: '₹',
  Budget: '₹/month',
  Holding: '₹ cost',
  Account: '₹',
  Card: '₹ due',
  Bill: '₹',
  Subscription: '₹',
  Revenue: '₹',
  Cost: '₹',
  Meal: 'kcal',
  Water: 'ml',
  'Body measurement': 'cm',
  Weight: 'kg',
  Steps: 'steps',
  Sleep: 'hours',
  Workout: 'min',
  Study: 'hours',
  Revision: 'hours',
  Grade: '%',
  Practice: 'min',
  Hobby: 'min',
  Reading: 'min',
  'Self-care': 'min',
  Metric: 'units',
  Goal: 'progress',
  Review: '/ 5',
}
export const uid = () => crypto.randomUUID()
export const newCalendarId = () => uid().replaceAll('-', '')
export const noteLimit = 12000
// Ranges annotate the plain text (and Quill's final newline), never raw HTML.
export const noteFormat = z.array(
  z.object({
    retain: z.number().int().positive(),
    attributes: z
      .strictObject({
        bold: z.literal(true).optional(),
        italic: z.literal(true).optional(),
        underline: z.literal(true).optional(),
        strike: z.literal(true).optional(),
        header: z.number().int().min(1).max(6).optional(),
        list: z.enum(['ordered', 'bullet', 'checked', 'unchecked']).optional(),
      })
      .optional(),
  }),
)
export type Notes = { notes: string; noteFormat?: z.infer<typeof noteFormat> | undefined }
export const reflectionKinds = ['Achievement', 'Failure', 'Learning'] as const
export type Reflection = { date: string; kind: (typeof reflectionKinds)[number] }
const fitsNote = ({ notes, noteFormat }: Notes) =>
  !noteFormat || noteFormat.reduce((n, op) => n + op.retain, 0) <= notes.length + 1
const formatError = 'Formatting extends beyond the note text.'
const reflectionNote = z
  .object({
    notes: z.string().max(noteLimit).regex(/\S/, 'Enter a reflection.'),
    noteFormat: noteFormat.optional(),
  })
  .refine(fitsNote, formatError)

export function reviewNotes(summary: string): Notes {
  const prompts = ['What worked?', 'What got in the way?', 'Next priority:']
  return {
    notes: [summary, ...prompts].join('\n\n') + '\n',
    noteFormat: [
      { retain: summary.length + 2 },
      ...prompts.flatMap((line, i) => [
        { retain: line.length + (i ? 1 : 0) },
        { retain: 1, attributes: { header: 2 } },
      ]),
    ],
  }
}
const schedule = z.object({
  id: z
    .string()
    .regex(/^[a-f0-9]{32}$/)
    .default(newCalendarId),
  duration: z.number().int().min(1).max(1440).default(30),
  reminders: z.array(z.number().int().min(0).max(40320)).max(2).default([10, 0]),
})
const entrySchema = z
  .object({
    id: z.string().min(1).default(uid),
    area: z.enum(areas),
    kind,
    title: z.string().trim().min(1).max(300),
    date: z.iso.date(),
    dueDate: z.iso.date().optional(),
    todo: z.boolean().optional(),
    syncedDone: z.boolean().optional(),
    calendar: schedule.optional(),
    time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .optional(),
    notes: z.string().max(noteLimit).default(''),
    noteFormat: noteFormat.optional(),
    category: z.string().default(''),
    amount: z.number().default(0),
    accountId: z.string().min(1).optional(),
    toId: z.string().min(1).optional(),
    holdingId: z.string().min(1).optional(),
    method: z.string().optional(),
    limit: z.number().positive().optional(),
    statementDay: z.number().int().min(1).max(31).optional(),
    dueDay: z.number().int().min(1).max(31).optional(),
    quantity: z.number().nonnegative().optional(),
    price: z.number().nonnegative().optional(),
    symbol: z.string().trim().toUpperCase().optional(),
    exchange: z.enum(['NSE', 'BOM']).optional(),
    sip: z.boolean().optional(),
    target: z.number().nonnegative().optional(),
    priority: z.enum(['High', 'Normal', 'Low']).default('Normal'),
    done: z.boolean().default(false),
    archived: z.boolean().default(false),
    project: z.string().optional(),
    period: z.enum(periods).optional(),
    end: z.iso.date().optional(),
    days: z.array(z.number().int().min(0).max(6)).default([]),
    checks: z.array(z.iso.date()).default([]),
    remote: z.string().optional(),
    synced: z.string().optional(),
    dirty: z.boolean().optional(),
    grams: z.number().positive().optional(),
    source: z.string().optional(),
  })
  .superRefine((r, ctx) => {
    const error = (message: string) => ctx.addIssue({ code: 'custom', message })
    if (!fitsNote(r)) error(formatError)
    // Older records and the planner's dedicated Plan/Review actions support every area.
    if (!planning.some((k) => k === r.kind) && !kinds[r.area].some((k) => k === r.kind))
      error(`Invalid ${r.area} entry: ${r.kind}`)
    if (
      r.accountId &&
      ![
        'Expense',
        'Refund',
        'Transfer',
        'Settlement',
        'Income',
        'Investment',
        'Sale',
        'Saving',
        'Reserve',
      ].includes(r.kind)
    )
      error('Only money movements can be linked to a payment account.')
    if (r.toId && !['Transfer', 'Settlement'].includes(r.kind)) error('Invalid destination account.')
    if (r.holdingId && !['Investment', 'Sale'].includes(r.kind)) error('Invalid holding link.')
    if (r.kind === 'Card' && Boolean(r.statementDay) !== Boolean(r.dueDay))
      error('Enter both statement and due days.')
    if (r.kind === 'Holding' && r.quantity === 0 && r.amount > 0)
      error('Enter opening units or leave units blank for a snapshot.')
    if (r.holdingId && !r.quantity) error('Enter the number of units traded.')
    if (r.calendar && !r.time) error('A calendar entry needs a date and start time.')
    if (r.kind === 'Goal' && !r.target) error('A goal needs a positive target.')
    if (r.kind === 'Review' && (r.amount < 1 || r.amount > 5)) error('Rate your review from 1 to 5.')
    if (r.kind === 'Grade' && r.amount > 100) error('Enter a grade between 0 and 100%.')
    if (r.amount < 0 && !['Reserve', 'Saving', 'Account', 'Metric'].includes(r.kind))
      error('Enter a non-negative value.')
    if (r.end && r.end < r.date) error('End date must follow the start date.')
    if (r.kind === 'Habit' && !r.days.length) error('Select at least one weekday.')
    if ((r.kind === 'Plan' || r.kind === 'Review') && !r.period) error('Select a planning period.')
  })
export type Entry = z.infer<typeof entrySchema>
export type Draft = z.input<typeof entrySchema>
export const entry = (d: Draft) => entrySchema.parse(d)
export const chatReply = z.object({
  answer: z.string().min(1),
  tasks: z.array(z.object({ title: z.string().min(1).max(300), date: z.iso.date() })).max(12),
})
const message = chatReply.extend({
  area: z.enum(areas),
  project: z.string().optional(),
  question: z.string(),
})
export const widgets = ['Priorities', 'Weekly habits', 'Goal progress', 'Cash flow'] as const
export const schema = z
  .object({
    version: z.literal(1),
    rows: z.array(entrySchema),
    reflections: z
      .record(z.iso.date(), z.partialRecord(z.enum(reflectionKinds), reflectionNote))
      .default({}),
    chats: z.array(message).default([]),
    layout: z.array(z.enum(widgets)).default([...widgets]),
    customLayout: z.boolean().optional(),
    reserveTarget: z.number().nonnegative().default(0),
  })
  .superRefine(({ rows }, ctx) => {
    try {
      validateLinks(rows)
    } catch (error) {
      if (!(error instanceof Error)) throw error
      ctx.addIssue({ code: 'custom', message: error.message })
    }
    const ids = new Set(rows.map((r) => r.id))
    const scheduledIds = rows.flatMap((r) => (r.calendar ? [r.calendar.id] : []))
    if (new Set(scheduledIds).size !== scheduledIds.length)
      ctx.addIssue({ code: 'custom', message: 'Duplicate calendar event IDs.' })
    const projects = new Set(rows.filter((r) => r.kind === 'Idea').map((r) => r.id))
    if (ids.size !== rows.length) ctx.addIssue({ code: 'custom', message: 'Duplicate record IDs.' })
    if (
      rows.some(
        (r) => r.project && (r.area !== 'Business' || r.kind === 'Idea' || !projects.has(r.project)),
      )
    )
      ctx.addIssue({ code: 'custom', message: 'Missing or invalid business idea.' })
  })
export type Data = z.infer<typeof schema>
export function overviewLayout(data: Data): Data['layout'] {
  // An earlier release stored its default order even when the user never customized it.
  return !data.customLayout &&
    data.layout.join('|') === 'Cash flow|Goal progress|Priorities|Weekly habits'
    ? [...widgets]
    : data.layout
}
export const empty = () => schema.parse({ version: 1, rows: [] })
export const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date())
export const startDate = () =>
  today() < '2027-01-01' ? '2027-01-01' : today() > '2027-12-31' ? '2027-12-31' : today()
const dateOf = (date: string) => new Date(date + 'T12:00:00Z')
export const shift = (date: string, n: number) =>
  new Date(dateOf(date).getTime() + n * 86400000).toISOString().slice(0, 10)
export const day = (date: string) => dateOf(date).getUTCDay()
export const pretty = (
  date: string,
  format: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' },
) => dateOf(date).toLocaleDateString('en-GB', { ...format, timeZone: 'UTC' })
export function range(date: string, p: Period) {
  let start = date,
    end = date
  if (p === 'Week') {
    start = shift(date, -((day(date) + 6) % 7))
    end = shift(start, 6)
  }
  if (p === 'Month') {
    start = date.slice(0, 7) + '-01'
    end = shift(shift(start, 32).slice(0, 7) + '-01', -1)
  }
  if (p === 'Year') {
    start = date.slice(0, 4) + '-01-01'
    end = date.slice(0, 4) + '-12-31'
  }
  return { start, end }
}
export const inRange = (date: string, r: ReturnType<typeof range>) => date >= r.start && date <= r.end
export const periodName = (d: string, p: Period) => {
  const { start, end } = range(d, p)
  return p === 'Year'
    ? d.slice(0, 4)
    : p === 'Month'
      ? pretty(d, { month: 'long', year: 'numeric' })
      : p === 'Week'
        ? `${pretty(start)}${start.slice(0, 4) !== end.slice(0, 4) ? ` ${start.slice(0, 4)}` : ''} – ${pretty(end)}, ${end.slice(0, 4)}`
        : pretty(d, { day: 'numeric', month: 'short', year: 'numeric' })
}
export const rupees = (value: number) =>
  value.toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
export const total = (rows: Entry[], kind: Kind) =>
  rows.reduce((a, r) => a + (r.kind === kind ? r.amount : 0), 0)
export const ratio = (a: number, b: number) =>
  b ? Math.min(100, Math.max(0, Math.round((a / b) * 100))) : 0
export const studyHours = (rows: Entry[]) => total(rows, 'Study') + total(rows, 'Revision')
export const freeTimeMinutes = (rows: Entry[]) =>
  freeTimeKinds.reduce((minutes, kind) => minutes + total(rows, kind), 0)
export const scheduled = (r: Entry, d: string) =>
  r.kind === 'Habit' && d >= r.date && (!r.end || d <= r.end) && r.days.includes(day(d))

export function toggleHabit(r: Entry, date: string) {
  return {
    ...r,
    checks: r.checks.includes(date) ? r.checks.filter((d) => d !== date) : [...r.checks, date],
  }
}

export function dailyLogs(rows: Entry[], date: string) {
  const active: Entry[] = []
  const completed: Entry[] = []
  for (const r of rows) {
    const occurrence = !r.archived && scheduled(r, date)
    if (r.date !== date && !occurrence) continue
    const done = occurrence ? r.checks.includes(date) : r.done
    if (done) completed.push(r)
    else active.push(r)
  }
  return { active, completed }
}

export const agendaDate = (r: Entry) => r.dueDate ?? r.date
export function agenda(rows: Entry[], date: string, period: Period, now = today()) {
  const span = range(date, period)
  const priority = { High: 0, Normal: 1, Low: 2 }
  const tasks = rows
    .filter(actionable)
    .sort(
      (a, b) =>
        agendaDate(a).localeCompare(agendaDate(b)) ||
        priority[a.priority] - priority[b.priority] ||
        (a.time ?? '24:00').localeCompare(b.time ?? '24:00'),
    )
  const current = tasks.filter((r) => inRange(agendaDate(r), span))
  const overdue = inRange(now, span)
    ? tasks.filter((r) => !r.done && !!r.dueDate && r.dueDate < span.start)
    : []
  const open = [...overdue, ...current.filter((r) => !r.done)]
  return { current, open, overdue, done: current.filter((r) => r.done).length }
}

export function habitProgress(rows: Entry[], date: string, period: Period) {
  const { start, end } = range(date, period)
  let expected = 0,
    checked = 0
  for (const habit of rows.filter((r) => r.kind === 'Habit' && !r.archived)) {
    for (let d = start; d <= end; d = shift(d, 1)) {
      if (!scheduled(habit, d)) continue
      expected++
      if (habit.checks.includes(d)) checked++
    }
  }
  return { expected, checked }
}
export function stats(rows: Entry[], date: string, period: Period) {
  const span = range(date, period)
  const current = rows.filter((r) => inRange(r.date, span))
  const tasks = current.filter(actionable)
  const done = tasks.filter((r) => r.done).length
  const income = total(current, 'Income'),
    expense = money(total(current, 'Expense') - total(current, 'Refund'))
  const goals = rows.filter((r) => r.kind === 'Goal' && !r.archived)
  const reserve = total(
    rows.filter((r) => r.date <= span.end),
    'Reserve',
  )
  return { span, current, tasks, done, income, expense, goals, reserve }
}
export function goalProgress(goals: Entry[]) {
  return goals.length
    ? Math.round(goals.reduce((n, g) => n + ratio(g.amount, g.target ?? 0), 0) / goals.length)
    : 0
}
export function series(rows: Entry[], date: string, p: Period) {
  const { start, end } = range(date, p)
  const points = []
  for (let d = start; d <= end; d = p === 'Year' ? shift(range(d, 'Month').end, 1) : shift(d, 1)) {
    const { income, expense } = stats(rows, d, p === 'Year' ? 'Month' : 'Day')
    points.push({
      label:
        p === 'Year'
          ? pretty(d, { month: 'short' })
          : p === 'Week'
            ? pretty(d, { weekday: 'short' })
            : d.slice(-2),
      income,
      expense,
    })
  }
  return points
}

export function reservePlan(data: Data, date: string) {
  const { rows, reserveTarget } = data
  const opening = total(
    rows.filter((r) => r.date < range(date, 'Year').start),
    'Reserve',
  )
  const monthly = total(
    rows.filter((r) => r.category === 'Reserve'),
    'Budget',
  )
  return Array.from({ length: 12 }, (_, i) => {
    const d = date.slice(0, 4) + '-' + String(i + 1).padStart(2, '0') + '-01'
    const target = Math.min(reserveTarget, opening + monthly * (i + 1))
    const balance = stats(rows, d, 'Month').reserve
    return { label: pretty(d, { month: 'short' }), target, balance }
  })
}
