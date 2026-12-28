import { PublicClientApplication } from '@azure/msal-browser'
import { z } from 'zod'
import { entry, startDate, type Entry } from './model'

const clientId = import.meta.env.VITE_MICROSOFT_CLIENT_ID
const api = 'https://graph.microsoft.com/v1.0'
let app: PublicClientApplication | undefined
async function connect(scope: string) {
  if (!clientId) throw Error('Set VITE_MICROSOFT_CLIENT_ID and register the redirect page first.')
  app ??= new PublicClientApplication({
    auth: {
      clientId,
      authority: 'https://login.microsoftonline.com/consumers',
      redirectUri: new URL('redirect.html', location.href).href,
    },
    cache: { cacheLocation: 'memoryStorage' },
  })
  await app.initialize()
  const account = app.getActiveAccount()
  const request = { scopes: [scope] }
  const auth = account
    ? await app.acquireTokenSilent({ ...request, account }).catch((error) => {
        if (error.name !== 'InteractionRequiredAuthError') throw error
        return app!.acquireTokenPopup({ ...request, account })
      })
    : await app.loginPopup({ ...request, prompt: 'select_account' })
  app.setActiveAccount(auth.account)
  return async (path: string, method = 'GET', body?: string, mime = 'application/json') => {
    const url = path.startsWith('/') ? api + path : path
    if (!url.startsWith(api + '/')) throw Error('Unexpected Microsoft pagination URL.')
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${auth.accessToken}`,
        ...(body ? { 'Content-Type': mime } : {}),
      },
      body: body ?? null,
    })
    if (!response.ok)
      throw Error(
        `Microsoft ${response.status}: ${response.statusText}. Check consent, file and connection.`,
      )
    return response
  }
}
export function disconnect() {
  app = undefined
}
export async function drive(csv?: string) {
  const graph = await connect('Files.ReadWrite.AppFolder')
  const { id } = await (await graph('/me/drive/special/approot')).json()
  const path = `/me/drive/items/${encodeURIComponent(id)}:/Daymark-2027.csv:/content`
  if (csv) {
    await graph(path, 'PUT', csv, 'text/csv')
    return ''
  }
  // The Graph /content redirect cannot be followed with CORS preflight in browsers.
  const item = await (await graph(path.replace(':/content', ''))).json()
  const url = item['@microsoft.graph.downloadUrl']
  if (!url?.startsWith('https://')) throw Error('OneDrive did not return a download URL.')
  const response = await fetch(url)
  if (!response.ok) throw Error(`OneDrive download failed (${response.status}).`)
  return response.text()
}
const remote = z.object({
  id: z.string(),
  title: z.string(),
  status: z.string(),
  lastModifiedDateTime: z.string(),
  body: z.object({ content: z.string() }).nullish(),
  dueDateTime: z.object({ dateTime: z.string() }).nullish(),
  reminderDateTime: z.object({ dateTime: z.string(), timeZone: z.string() }).nullish(),
  isReminderOn: z.boolean().optional(),
  importance: z.enum(['normal', 'high', 'low']),
})
type Task = z.infer<typeof remote>
const tag = /\n?\[Daymark:([\w-]+)\]$/
function fromGraph(t: Task, local?: Entry) {
  const reminder = t.isReminderOn ? t.reminderDateTime : null
  let time = reminder?.dateTime.slice(11, 16)
  if (reminder?.timeZone === 'UTC')
    time = new Date(Date.parse(reminder.dateTime.slice(0, 19) + 'Z') + 19800000)
      .toISOString()
      .slice(11, 16)
  return entry({
    ...local,
    area: local?.area ?? 'Professional',
    kind: 'Task',
    title: t.title,
    date: t.dueDateTime?.dateTime.slice(0, 10) ?? local?.date ?? startDate(),
    time: time ?? (local?.calendar ? local.time : undefined),
    priority: t.importance === 'high' ? 'High' : t.importance === 'low' ? 'Low' : 'Normal',
    notes: (t.body?.content ?? '').trimEnd().replace(tag, '').trimEnd(),
    done: t.status === 'completed',
    remote: t.id,
    synced: t.lastModifiedDateTime,
    dirty: false,
  })
}
export async function syncTasks(rows: Entry[]) {
  const graph = await connect('Tasks.ReadWrite')
  async function all(path: string) {
    const items: unknown[] = []
    while (path) {
      const batch = await (await graph(path)).json()
      items.push(...batch.value)
      path = batch['@odata.nextLink']
    }
    return items
  }
  const displayName = 'Daymark 2027'
  const lists = z
    .array(z.object({ id: z.string(), displayName: z.string() }))
    .parse(await all('/me/todo/lists'))
  const list =
    lists.find((l) => l.displayName === displayName) ??
    (await (await graph('/me/todo/lists', 'POST', JSON.stringify({ displayName }))).json())
  const path = `/me/todo/lists/${encodeURIComponent(list.id)}/tasks`
  const tasks = z.array(remote).parse(await all(path))
  const result = [...rows]
  const matched = new Set<string>()
  for (const [index, r] of rows.entries()) {
    if (r.kind !== 'Task') continue
    const t = tasks.find((t) =>
      r.remote ? t.id === r.remote : t.body?.content.trimEnd().match(tag)?.[1] === r.id,
    )
    if (r.remote && !t)
      throw Error(
        `“${r.title}” is missing from the linked list. Restore it in To Do or unlink the task in its editor.`,
      )
    if (t) {
      matched.add(t.id)
      if (!r.dirty) {
        result[index] = fromGraph(t, r)
        continue
      }
      if (
        r.synced &&
        t.lastModifiedDateTime !== r.synced &&
        !confirm(`Both copies of “${r.title}” changed. OK: use planner. Cancel: use To Do.`)
      ) {
        result[index] = fromGraph(t, r)
        continue
      }
    }
    const body = {
      title: r.title,
      body: { contentType: 'text', content: `${r.notes}\n[Daymark:${r.id}]` },
      importance: r.priority.toLowerCase(),
      status: r.done ? 'completed' : 'notStarted',
      dueDateTime: { dateTime: r.date + 'T00:00:00', timeZone: 'India Standard Time' },
      isReminderOn: !!r.time,
      reminderDateTime: r.time
        ? { dateTime: `${r.date}T${r.time}:00`, timeZone: 'India Standard Time' }
        : null,
    }
    const url = t ? `${path}/${encodeURIComponent(t.id)}` : path
    const res = await graph(url, t ? 'PATCH' : 'POST', JSON.stringify(body))
    const saved = remote.parse(await (res.status === 204 ? await graph(url) : res).json())
    result[index] = entry({ ...r, remote: saved.id, synced: saved.lastModifiedDateTime, dirty: false })
  }
  for (const t of tasks) if (!matched.has(t.id)) result.push(fromGraph(t))
  return result
}
