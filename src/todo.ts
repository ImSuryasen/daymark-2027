import { z } from 'zod'
import { kindLabels, units, type Entry } from './model'

export type Graph = (path: string, method?: string, body?: string) => Promise<Response>
const page = z.object({ value: z.array(z.unknown()), '@odata.nextLink': z.string().optional() })
const list = z.object({ id: z.string(), wellknownListName: z.string().nullish() })
const task = z.object({
  id: z.string(),
  status: z.string(),
  lastModifiedDateTime: z.string(),
  body: z.object({ content: z.string().nullish() }).nullish(),
})

async function* collection(graph: Graph, path: string) {
  while (path) {
    const result = page.parse(await (await graph(path)).json())
    yield* result.value
    path = result['@odata.nextLink'] ?? ''
  }
}

async function tasksPath(graph: Graph) {
  for await (const item of collection(graph, '/me/todo/lists?$select=id,wellknownListName')) {
    const current = list.parse(item)
    if (current.wellknownListName === 'defaultList')
      return `/me/todo/lists/${encodeURIComponent(current.id)}/tasks`
  }
  throw Error('Microsoft did not return the built-in Tasks list. Open Microsoft To Do and try again.')
}

const tag = (r: Entry) => `[Daymark:${encodeURIComponent(r.id)}]`
function html(text: string) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace(/\r?\n/g, '<br>')
}
const when = (date: string, time: string) => ({
  dateTime: `${date}T${time}:00`,
  timeZone: 'India Standard Time',
})

export function taskBody(r: Entry, titles: Map<string, string>, updating = false) {
  const lines = [
    `${r.area} · ${kindLabels[r.kind] ?? r.kind}`,
    `Entry date: ${r.date}`,
    r.time && `Time: ${r.time} IST`,
    r.category && `Category: ${r.category}`,
    r.period && `Period: ${r.period}`,
    units[r.kind] && `Value: ${r.amount} ${units[r.kind]}`,
    r.target !== undefined && `${r.kind === 'Holding' ? 'Market value' : 'Target'}: ${r.target}`,
    r.project && `Idea: ${titles.get(r.project)}`,
    r.accountId && `Account: ${titles.get(r.accountId)}`,
    r.toId && `To: ${titles.get(r.toId)}`,
    r.holdingId && `Holding: ${titles.get(r.holdingId)}`,
    r.method && `Method: ${r.method}`,
    r.limit !== undefined && `Credit limit: ₹${r.limit}`,
    r.statementDay && `Statement day: ${r.statementDay}`,
    r.dueDay && `Payment day: ${r.dueDay}`,
    r.quantity !== undefined && `Units: ${r.quantity}`,
    r.price !== undefined && `Unit price: ₹${r.price}`,
    r.symbol && `Ticker: ${r.symbol} (${r.exchange ?? 'NSE'})`,
    r.sip && 'SIP',
    r.grams && `Serving: ${r.grams} g`,
    r.source && `Source: ${r.source}`,
    r.end && `Ends: ${r.end}`,
    r.days.length > 0 &&
      `Days: ${r.days.map((d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(', ')}`,
    r.checks.length > 0 && `Habit checks: ${r.checks.join(', ')}`,
    r.archived && 'Archived',
    r.calendar &&
      `Calendar: ${r.calendar.duration} min; reminders (minutes before): ${r.calendar.reminders.join(', ') || 'none'}`,
    r.notes && `\n${r.notes}`,
    `\n${tag(r)}`,
  ]
  const clear = updating ? null : undefined
  return {
    title: r.title,
    body: { contentType: 'html', content: html(lines.filter(Boolean).join('\n')) },
    importance: r.priority.toLowerCase(),
    status: r.done ? 'completed' : 'notStarted',
    dueDateTime: r.dueDate ? when(r.dueDate, '00:00') : clear,
    isReminderOn: !!r.time && !r.done,
    reminderDateTime: r.time && !r.done ? when(r.dueDate ?? r.date, r.time) : clear,
  }
}

export const pendingTodo = (r: Entry) => r.todo && (!r.remote || r.dirty)

export async function syncTasks(rows: Entry[], graph: Graph, pull = true) {
  const selected = rows.filter((r) => r.todo && (pull || pendingTodo(r)))
  if (!selected.length) return rows
  const path = await tasksPath(graph)
  const markers = new Set(selected.map(tag))
  const matches = new Map<string, z.infer<typeof task>>()
  // Recover a successful POST even if the subsequent Daymark save was interrupted.
  for await (const item of collection(
    graph,
    `${path}?$select=id,status,lastModifiedDateTime,body&$top=100`,
  )) {
    const remote = task.parse(item)
    const marker = remote.body?.content
      ?.replace(/<[^>]*>/g, '\n')
      .trimEnd()
      .split(/\r?\n/)
      .at(-1)
      ?.trim()
    if (marker && markers.has(marker)) matches.set(marker, remote)
  }
  const result = [...rows]
  const titles = new Map(rows.map((r) => [r.id, r.title]))
  let changed = false
  for (const [index, r] of rows.entries()) {
    if (!r.todo || (!pull && !pendingTodo(r))) continue
    const remote = matches.get(tag(r))
    if (r.remote && remote?.id !== r.remote)
      throw Error(
        `“${r.title}” is missing from Tasks or its Daymark marker changed. Restore it or unlink it in the editor.`,
      )
    const done = remote && (!r.dirty || r.done === r.syncedDone) ? remote.status === 'completed' : r.done
    let saved = remote
    if (!remote || r.dirty) {
      const url = remote ? `${path}/${encodeURIComponent(remote.id)}` : path
      const response = await graph(
        url,
        remote ? 'PATCH' : 'POST',
        JSON.stringify(taskBody({ ...r, done }, titles, !!remote)),
      )
      saved = task.parse(await (response.status === 204 ? await graph(url) : response).json())
    }
    if (saved && (r.dirty || !r.remote || r.done !== done || r.synced !== saved.lastModifiedDateTime)) {
      result[index] = {
        ...r,
        done,
        remote: saved.id,
        synced: saved.lastModifiedDateTime,
        syncedDone: done,
        dirty: false,
      }
      changed = true
    }
  }
  return changed ? result : rows
}
