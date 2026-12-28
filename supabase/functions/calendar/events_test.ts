import assert from 'node:assert/strict'
import { calendarEvent, changes } from './events.ts'

const task = {
  title: 'Evening training',
  date: '2027-12-31',
  time: '23:45',
  done: false,
  calendar: { id: 'abcdef0123456789abcdef0123456789', duration: 30, reminders: [10, 0] },
}
Deno.test('IST start, duration crossing midnight, separate popup reminders and no notes', () => {
  const input = { ...task, notes: 'Do not share' }
  const result = calendarEvent(input)
  assert.equal(result.start.dateTime, '2027-12-31T18:15:00.000Z')
  assert.equal(result.end.dateTime, '2027-12-31T18:45:00.000Z')
  assert.deepEqual(result.reminders, {
    useDefault: false,
    overrides: [
      { method: 'popup', minutes: 10 },
      { method: 'popup', minutes: 0 },
    ],
  })
  assert(!JSON.stringify(result).includes(input.notes))
})
Deno.test('replays are skipped; moving, completing or removing updates the same event', () => {
  const [created] = changes([task], {}).updates
  const index = { [created.id]: JSON.stringify(created) }
  assert.deepEqual(changes([task], index), { updates: [], removals: [] })
  const [moved] = changes([{ ...task, time: '15:00' }], index).updates
  assert.equal(moved.id, created.id)
  assert.equal(moved.start.dateTime, '2027-12-31T09:30:00.000Z')
  assert.deepEqual(changes([{ ...task, done: true }], index).updates[0].reminders.overrides, [])
  assert.deepEqual(changes([], index).removals, [created.id])
})
