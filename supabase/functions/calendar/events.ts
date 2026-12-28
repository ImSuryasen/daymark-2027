export type CalendarTask = {
  title: string
  date: string
  time: string
  done: boolean
  calendar: { id: string; duration: number; reminders: number[] }
}

export function calendarEvent(task: CalendarTask) {
  const { duration, reminders, id } = task.calendar
  const start = new Date(`${task.date}T${task.time}:00+05:30`)
  if (
    !/^[a-f0-9]{32}$/.test(id) ||
    !Number.isFinite(start.valueOf()) ||
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 1440 ||
    !Array.isArray(reminders) ||
    reminders.length > 2 ||
    reminders.some((m) => !Number.isInteger(m) || m < 0 || m > 40320)
  )
    throw new Error('Invalid calendar schedule')
  const timeZone = 'Asia/Kolkata'
  return {
    id: `dm${id}`,
    summary: task.done ? `Completed: ${task.title}` : task.title,
    start: { dateTime: start.toISOString(), timeZone },
    end: { dateTime: new Date(start.getTime() + duration * 60000).toISOString(), timeZone },
    reminders: {
      useDefault: false,
      overrides: task.done ? [] : reminders.map((minutes) => ({ method: 'popup', minutes })),
    },
  }
}

export type EventIndex = Record<string, string>

export function changes(tasks: CalendarTask[], previous: EventIndex) {
  const events = tasks.map(calendarEvent)
  const active = new Set(events.map((e) => e.id))
  if (active.size !== events.length) throw new Error('Duplicate calendar ID')
  const updates = events.filter((e) => previous[e.id] !== JSON.stringify(e))
  const removals = Object.keys(previous).filter((id) => !active.has(id))
  return { updates, removals }
}
