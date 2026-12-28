import test from 'node:test'
import assert from 'node:assert/strict'
import { empty, entry, range, reservePlan, schema, scheduled, stats } from './model.ts'
import { financeCSV, readFinance } from './storage.ts'

const base = { area: 'Finance', date: '2027-01-01', title: 'Example' } as const
test('time alone never shares a task, and opting in requires a valid start and schedule', () => {
  const task = { ...base, kind: 'Task', time: '09:30' } as const
  assert.equal(entry(task).calendar, undefined)
  assert.throws(() => entry({ ...base, kind: 'Task', calendar: {} }))
  assert.throws(() => entry({ ...task, calendar: { duration: 0 } }))
  assert.throws(() => entry({ ...task, kind: 'Expense', calendar: {} }))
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
