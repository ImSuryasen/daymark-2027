import test from 'node:test'
import assert from 'node:assert/strict'
import {
  agenda,
  areas,
  dailyLogs,
  habitProgress,
  empty,
  entry,
  freeTimeMinutes,
  options,
  overviewLayout,
  periodName,
  range,
  reservePlan,
  reviewNotes,
  schema,
  scheduled,
  stats,
  studyHours,
  toggleHabit,
} from './model.ts'
import { reportSheets } from './reports.ts'
import { financeCSV, readFinance } from './storage.ts'

const base = { area: 'Finance', date: '2027-01-01', title: 'Example' } as const
test('daily logs keep tasks on the entry date and complete only the scheduled habit occurrence', () => {
  const task = entry({ ...base, kind: 'Task', done: true, dueDate: '2027-01-02' })
  const expense = entry({ ...base, kind: 'Expense', amount: 50 })
  const habit = entry({ ...base, area: 'Health', kind: 'Habit', date: '2026-12-01', days: [5, 6] })
  const checked = toggleHabit(habit, base.date)
  const rows = [task, expense, checked]
  assert.deepEqual(dailyLogs(rows, base.date), { active: [expense], completed: [task, checked] })
  assert.deepEqual(dailyLogs(rows, task.dueDate!), { active: [checked], completed: [] })
  assert.deepEqual(toggleHabit(checked, base.date), habit)
  assert.deepEqual(dailyLogs(rows, '2027-01-03'), { active: [], completed: [] })
})
test('daily notes survive backup by day and category without creating regular entries', () => {
  const legacy = schema.parse({ version: 1, rows: [] })
  assert.deepEqual(legacy.reflections, {})
  const reflections = {
    [base.date]: {
      Achievement: { notes: 'One', noteFormat: [{ retain: 3, attributes: { bold: true } }] },
      Failure: { notes: 'Two' },
      Learning: { notes: 'Three' },
    },
    '2027-01-02': { Learning: { notes: 'Four' } },
  }
  const restored = schema.parse(JSON.parse(JSON.stringify({ ...legacy, reflections })))
  assert.deepEqual(restored.reflections, reflections)
  assert.deepEqual(restored.rows, [])
  assert.throws(() => schema.parse({ ...legacy, reflections: { '2027-02-29': reflections[base.date] } }))
  assert.throws(
    () =>
      schema.parse({
        ...legacy,
        reflections: {
          [base.date]: { Learning: { notes: 'x', noteFormat: [{ retain: 3 }] } },
        },
      }),
    /beyond/,
  )
})
test('period reports include only matching records, checks and private notes within inclusive boundaries', () => {
  const bank = entry({ ...base, kind: 'Account', date: '2026-07-01', title: 'Bank' })
  const spend = entry({
    ...base,
    kind: 'Expense',
    accountId: bank.id,
    amount: 20,
    remote: 'internal-id',
  })
  const task = entry({
    ...base,
    area: 'Academic',
    kind: 'Task',
    date: '2026-12-28',
    dueDate: '2027-01-04',
  })
  const habit = entry({
    ...base,
    area: 'Health',
    kind: 'Habit',
    date: '2026-12-01',
    days: [0],
    checks: ['2026-12-27', '2027-01-03', '2027-01-10'],
  })
  const later = entry({ ...base, kind: 'Task', date: '2027-12-31' })
  const rows = [bank, spend, task, habit, later]
  const data = {
    ...empty(),
    rows,
    reflections: {
      '2027-01-03': { Learning: { notes: 'End of week' } },
      '2027-01-04': { Failure: { notes: 'Next week' } },
    },
  }
  const scope = { data, rows, date: base.date, area: 'All', period: 'Week' } as const
  const week = reportSheets(scope, true)
  assert.deepEqual(
    week.map((s) => s.name),
    ['Finance', 'Academic', 'Habit checks', 'Daily reflections'],
  )
  assert.equal(week[0]?.rows[0]?.['Account / card'], 'Bank')
  assert.equal(JSON.stringify(week).includes('internal-id'), false)
  assert.equal(week[1]?.rows[0]?.['Due date'], task.dueDate)
  assert.deepEqual(
    week[2]?.rows.map((r) => r.Date),
    ['2027-01-03'],
  )
  assert.deepEqual(
    week[3]?.rows.map((r) => r.Learning),
    ['End of week'],
  )
  assert.deepEqual(
    reportSheets({ ...scope, period: 'Month' }, false).map((s) => s.name),
    ['Finance', 'Habit checks'],
  )
  const year = reportSheets({ ...scope, period: 'Year', area: 'Finance' }, false)
  assert.deepEqual(
    year[0]?.rows.map((r) => r.Date),
    [base.date, later.date],
  )
  assert.deepEqual(reportSheets({ ...scope, rows: [later] }, false), [])
})
test('review headings survive backups and finance CSV without adding markup to plain notes', () => {
  const review = entry({
    ...base,
    kind: 'Review',
    period: 'Week',
    amount: 4,
    ...reviewNotes('Two sessions'),
  })
  let index = 0
  const headings = []
  for (const run of review.noteFormat ?? []) {
    if (run.attributes?.header) {
      assert.equal(review.notes[index], '\n')
      headings.push(review.notes.slice(0, index).split('\n').at(-1))
    }
    index += run.retain
  }
  assert.deepEqual(headings, ['What worked?', 'What got in the way?', 'Next priority:'])
  const restored = schema.parse(JSON.parse(JSON.stringify({ ...empty(), rows: [review] })))
  const imported = readFinance(financeCSV(restored.rows))[0]
  assert.equal(imported?.notes, review.notes)
  assert.deepEqual(imported?.noteFormat, review.noteFormat)
})
test('plain notes need no styling, and imported formatting cannot insert content or exceed the note', () => {
  const note = entry({ ...base, kind: 'Note', notes: 'a < b\n\nEnd' })
  assert.equal(note.noteFormat, undefined)
  assert.throws(
    () => entry({ ...note, noteFormat: [{ retain: 100, attributes: { bold: true } }] }),
    /beyond/,
  )
  assert.throws(() =>
    schema.parse({ ...empty(), rows: [{ ...note, noteFormat: [{ insert: 'other' }] }] }),
  )
})
test('agenda orders by deadline and priority, carrying only missed deadlines into the current week', () => {
  const task = entry({ ...base, kind: 'Task' })
  const rows = [
    { ...task, title: 'Next week', dueDate: '2027-01-04' },
    { ...task, title: 'Normal' },
    { ...task, title: 'Priority', date: '2026-12-10', priority: 'High' as const, dueDate: '2027-01-01' },
    { ...task, title: 'Late', date: '2026-12-25', dueDate: '2026-12-26' },
    { ...task, title: 'Old log', date: '2026-12-27' },
    { ...task, title: 'Finished', done: true },
  ]
  const now = agenda(rows, base.date, 'Week', base.date)
  assert.deepEqual(
    now.open.map((r) => r.title),
    ['Late', 'Priority', 'Normal'],
  )
  assert.equal(now.done, 1)
  assert.deepEqual(
    agenda(rows, '2027-01-05', 'Week', base.date).open.map((r) => r.title),
    ['Next week'],
  )
  assert.equal(periodName(base.date, 'Week'), '28 Dec 2026 – 3 Jan, 2027')
})
test('habit totals include only scheduled checks in the selected period', () => {
  const habit = entry({
    ...base,
    kind: 'Habit',
    days: [5, 6],
    checks: ['2026-12-26', '2027-01-01', '2027-01-03'],
  })
  assert.deepEqual(habitProgress([habit, { ...habit, archived: true }], base.date, 'Week'), {
    expected: 2,
    checked: 1,
  })
})
test('the old default shows priorities first without overwriting a deliberate panel order', () => {
  const data = schema.parse({
    version: 1,
    rows: [],
    layout: ['Cash flow', 'Goal progress', 'Priorities', 'Weekly habits'],
  })
  assert.deepEqual(overviewLayout(data).slice(0, 2), ['Priorities', 'Weekly habits'])
  assert.deepEqual(overviewLayout({ ...data, customLayout: true }), data.layout)
  assert.deepEqual(overviewLayout({ ...data, layout: ['Goal progress'] }), ['Goal progress'])
})
test('the editor limits new entries by area without rejecting older planning records', () => {
  assert.ok(options('Business').includes('Lead'))
  assert.ok(!options('Business').includes('Habit'))
  assert.ok(!options('Health').includes('Lead'))
  assert.throws(() => entry({ ...base, area: 'Health', kind: 'Lead' }), /Invalid Health entry/)
  const habit = entry({ ...base, area: 'Business', kind: 'Habit', days: [1, 3] })
  assert.deepEqual(schema.parse({ version: 1, rows: [habit] }).rows, [habit])
})
test('bill reminders are actionable but never count as expenses, even when completed', () => {
  const rows = [
    entry({ ...base, kind: 'Bill', amount: 2000 }),
    entry({ ...base, kind: 'Subscription', amount: 500, done: true }),
    entry({ ...base, kind: 'Expense', amount: 500 }),
  ]
  const period = stats(readFinance(financeCSV(rows)), base.date, 'Month')
  assert.equal(period.expense, 500)
  assert.equal(period.tasks.length, 2)
  assert.equal(period.done, 1)
})
test('academic revision contributes to study time, quizzes to deadlines and grades stay within 100%', () => {
  const academic = { ...base, area: 'Academic' } as const
  const rows = [
    entry({ ...academic, kind: 'Revision', amount: 1.5 }),
    entry({ ...academic, kind: 'Study', amount: 2 }),
    entry({ ...academic, kind: 'Quiz' }),
    entry({ ...academic, kind: 'Grade', amount: 90 }),
  ]
  assert.equal(studyHours(rows), 3.5)
  assert.deepEqual(
    stats(rows, base.date, 'Day').tasks.map((r) => r.kind),
    ['Quiz'],
  )
  assert.throws(() => entry({ ...academic, kind: 'Grade', amount: 101 }), /grade/)
})
test('personal reminders appear in agenda without counting as spending or free time', () => {
  const personal = { ...base, area: 'Personal' } as const
  const rows = [
    entry({ ...personal, kind: 'Shopping list', dueDate: '2027-01-02' }),
    entry({ ...personal, kind: 'Birthday', time: '09:00' }),
    entry({ ...personal, kind: 'Reading', amount: 25 }),
    entry({ ...personal, kind: 'Self-care', amount: 10 }),
    entry({ ...personal, kind: 'Hobby', amount: 40 }),
    entry({ ...base, area: 'Professional', kind: 'Practice', amount: 30 }),
  ]
  assert.deepEqual(
    agenda(rows, base.date, 'Week').current.map((r) => r.kind),
    ['Birthday', 'Shopping list'],
  )
  assert.equal(freeTimeMinutes(rows), 75)
  assert.equal(stats(rows, base.date, 'Week').expense, 0)
  assert.throws(() => entry({ ...personal, kind: 'Expense' }), /Invalid Personal entry/)
  assert.throws(() => entry({ ...base, area: 'Academic', kind: 'Reading' }), /Invalid Academic entry/)
})
test('personal records and habits survive backup and export separately from other areas', () => {
  const personal = { ...base, area: 'Personal' } as const
  const rows = [
    entry({ ...personal, kind: 'Hobby', amount: 20 }),
    entry({ ...personal, kind: 'Habit', days: [5], checks: [base.date] }),
    entry({ ...base, area: 'Health', kind: 'Habit', days: [5], checks: [base.date] }),
  ]
  const data = schema.parse(JSON.parse(JSON.stringify({ ...empty(), rows })))
  const sheets = reportSheets(
    { data, rows: data.rows, area: 'Personal', date: base.date, period: 'Week' },
    false,
  )
  assert.deepEqual(
    sheets.map((sheet) => sheet.name),
    ['Personal', 'Habit checks'],
  )
  assert.deepEqual(
    sheets[0]?.rows.map((r) => r.Type),
    ['Hobby', 'Habit'],
  )
  assert.equal(sheets[0]?.rows[0]?.Unit, 'min')
  assert.deepEqual(
    sheets[1]?.rows.map((r) => r.Area),
    ['Personal'],
  )
})
test('every area and entry type supports calendar opt-in with a required start time', () => {
  for (const area of areas) {
    for (const kind of options(area)) {
      const draft = {
        ...base,
        area,
        kind,
        days: [1, 3],
        period: 'Week' as const,
        amount: 2,
        target: 5,
      }
      assert.equal(entry({ ...draft, time: '09:30' }).calendar, undefined)
      assert.throws(() => entry({ ...draft, calendar: {} }), /start time/)
      const saved = entry({ ...draft, time: '09:30', calendar: {} })
      assert.ok(saved.calendar, `${area} / ${kind}`)
      assert.deepEqual(entry(saved).calendar, saved.calendar)
    }
  }
})
test('calendar schedules validate duration and give repeated entries unique event IDs', () => {
  const task = { ...base, kind: 'Task', time: '09:30' } as const
  assert.throws(() => entry({ ...task, calendar: { duration: 0 } }))
  const first = entry({ ...task, calendar: {} })
  const second = entry({ ...task, calendar: {} })
  assert.equal(first.calendar?.duration, 30)
  assert.deepEqual(first.calendar?.reminders, [10, 0])
  assert.notEqual(first.calendar?.id, second.calendar?.id)
  assert.throws(() =>
    schema.parse({ ...empty(), rows: [first, { ...second, calendar: first.calendar }] }),
  )
})
test('reserve plans include opening savings but not spending, settlements or assumed deposits', () => {
  const rows = [
    entry({ ...base, kind: 'Reserve', date: '2026-12-31', amount: 80 }),
    entry({ ...base, kind: 'Budget', category: 'Reserve', amount: 30 }),
    entry({ ...base, kind: 'Reserve', amount: 10 }),
    entry({ ...base, kind: 'Expense', amount: 40 }),
    entry({ ...base, kind: 'Settlement', amount: 40 }),
    entry({ ...base, kind: 'Reserve', date: '2027-03-01', amount: -5 }),
  ]
  const plan = reservePlan({ ...empty(), rows, reserveTarget: 150 }, base.date)
  assert.deepEqual(
    plan.slice(0, 3).map((p) => [p.balance, p.target]),
    [
      [90, 110],
      [90, 140],
      [85, 150],
    ],
  )
  assert.equal(stats(rows, base.date, 'Month').expense, 40)
})
test('weeks cross year boundaries; habits respect inclusive start, end and weekdays', () => {
  assert.deepEqual(range(base.date, 'Week'), { start: '2026-12-28', end: '2027-01-03' })
  const r = entry({ ...base, kind: 'Habit', days: [5], end: '2027-01-08' })
  assert.deepEqual(
    ['2026-12-25', '2027-01-01', '2027-01-02', '2027-01-08', '2027-01-15'].map((d) => scheduled(r, d)),
    [false, true, false, true, false],
  )
})
test('reject records attached to a different area or an absent idea', () => {
  assert.throws(() =>
    schema.parse({
      version: 1,
      rows: [{ ...base, kind: 'Task', project: 'missing', area: 'Business' }],
    }),
  )
  assert.throws(() => entry({ ...base, kind: 'Meal' }))
})
test('finance CSV round-trips quoted fields, withdrawals and routine checks, excluding other areas', () => {
  const rows = [
    entry({ ...base, kind: 'Reserve', title: '=example', notes: 'First, line\n"second"', amount: -20 }),
    entry({ ...base, kind: 'Habit', days: [1, 3], checks: ['2027-01-04'] }),
    entry({ ...base, kind: 'Task', area: 'Health' }),
  ]
  const csv = financeCSV(rows)
  assert.ok(csv.includes("'=example"))
  const parsed = readFinance(csv)
  assert.equal(parsed.length, 2)
  assert.equal(parsed[0]?.amount, -20)
  assert.equal(parsed[0]?.title, '=example')
  assert.equal(parsed[0]?.notes, rows[0]?.notes)
  assert.deepEqual(parsed[1]?.checks, ['2027-01-04'])
  assert.throws(() => readFinance('id,name\n1,test'))
})
