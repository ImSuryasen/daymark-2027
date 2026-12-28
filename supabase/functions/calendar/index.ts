import { Google, generateCodeVerifier, generateState, OAuth2RequestError } from 'npm:arctic@3.7.0'
import postgres from 'npm:postgres@3.4.7'
import { changes, type CalendarTask, type EventIndex } from './events.ts'

const scope = 'https://www.googleapis.com/auth/calendar.app.created'
const site = Deno.env.get('DAYMARK_URL')!
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Cache-Control': 'no-store',
}
const reply = (data: object, status = 200) => Response.json(data, { status, headers: cors })
const fail = (error: string, status = 400) => reply({ error }, status)
const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, {
  prepare: false,
  max: 1,
  idle_timeout: 10,
  connect_timeout: 10,
})
const google = new Google(Deno.env.get('GOOGLE_CLIENT_ID')!, Deno.env.get('GOOGLE_CLIENT_SECRET')!, site)
type Link = { calendar_id: string; secret_id: string | null; events: EventIndex }
class CalendarError extends Error {}

async function api(token: string, path: string, method = 'GET', body?: object, allowed: number[] = []) {
  const response = await fetch(`https://www.googleapis.com/calendar/v3/calendars${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12000),
  })
  if (!response.ok && !allowed.includes(response.status)) {
    if (response.status === 401 || response.status === 403)
      throw new CalendarError(
        'Google denied calendar access. Reconnect in Settings & data or retry later.',
      )
    throw new CalendarError(
      `Google Calendar returned ${response.status}. Retry sync in Settings & data.`,
    )
  }
  return response
}

async function calendarTasks(tx: postgres.TransactionSql, owner: string) {
  return tx<CalendarTask[]>`
    select item->>'title' as title, item->>'date' as date, item->>'time' as time,
      (item->>'done')::boolean as done, item->'calendar' as calendar
    from public.planners p, lateral jsonb_array_elements(p.data->'rows') item
    where p.owner=${owner} and item->>'kind' in ('Task','Assignment','Exam')
      and jsonb_typeof(item->'calendar')='object'`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return fail('POST required', 405)
  const auth = req.headers.get('authorization')
  if (!auth?.startsWith('Bearer ')) return fail('Sign in to Daymark.', 401)
  try {
    const key =
      Deno.env.get('SUPABASE_ANON_KEY') ?? JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')!).default
    const user = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, {
      headers: { Authorization: auth, apikey: key },
    })
    if (!user.ok) return fail('Sign in again to use Calendar.', 401)
    const { id: owner, is_anonymous } = await user.json()
    if (!owner || is_anonymous) return fail('A confirmed Daymark account is required.', 403)
    const { action, code, verifier } = await req.json()
    if (action === 'authorize') {
      const state = generateState(),
        verifier = generateCodeVerifier()
      const url = google.createAuthorizationURL(state, verifier, [scope])
      url.searchParams.set('access_type', 'offline')
      url.searchParams.set('prompt', 'consent select_account')
      return reply({ url: url.href, state, verifier })
    }
    if (!['connect', 'sync', 'disconnect'].includes(action)) return fail('Unknown calendar action.')
    return await sql.begin(async (tx) => {
      // Serialize changes from multiple devices, including the first connection.
      await tx`select pg_advisory_xact_lock(hashtextextended(${owner}, 0))`
      const [link] = await tx<Link[]>`select * from daymark_private.calendar_links where owner=${owner}`
      const path = link ? `/${encodeURIComponent(link.calendar_id)}` : ''
      if (action === 'connect') {
        if (typeof code !== 'string' || typeof verifier !== 'string')
          return fail('Missing Google authorization.')
        const tokens = await google.validateAuthorizationCode(code, verifier)
        if (!tokens.hasRefreshToken() || !tokens.scopes().includes(scope))
          return fail('Grant Daymark calendar access and allow offline access.')
        let calendarId = link?.calendar_id
        if (calendarId) {
          const existing = await api(tokens.accessToken(), path, 'GET', undefined, [404])
          if (!existing.ok) return fail('Reconnect the Google account that owns your Daymark calendar.')
        } else {
          const created = await api(tokens.accessToken(), '', 'POST', {
            summary: 'Daymark',
            timeZone: 'Asia/Kolkata',
          })
          calendarId = (await created.json()).id
        }
        if (!calendarId) throw new CalendarError('Google did not return a calendar ID.')
        await tx`insert into daymark_private.calendar_links(owner,calendar_id,secret_id)
          values(${owner},${calendarId},vault.create_secret(${tokens.refreshToken()}))
          on conflict(owner) do update set secret_id=excluded.secret_id`
        return reply({ connected: true })
      }
      if (!link?.secret_id) return reply({ connected: false })
      const tasks = await calendarTasks(tx, owner)
      const { updates, removals } = changes(tasks, link.events)
      const count = updates.length + removals.length
      if (action === 'sync' && !count) return reply({ connected: true, remaining: 0 })
      const [secret] = await tx<
        { token: string }[]
      >`select decrypted_secret as token from vault.decrypted_secrets where id=${link.secret_id}`
      if (!secret?.token) throw new CalendarError('Reconnect Google Calendar in Settings & data.')
      if (action === 'disconnect') {
        const revoked = await fetch('https://oauth2.googleapis.com/revoke', {
          method: 'POST',
          body: new URLSearchParams({ token: secret.token }),
        })
        if (!revoked.ok && revoked.status !== 400)
          throw new CalendarError('Google could not revoke access. Try again.')
        await tx`update daymark_private.calendar_links set secret_id=null where owner=${owner}`
        return reply({ connected: false })
      }
      const tokens = await google.refreshAccessToken(secret.token)
      const token = tokens.accessToken()
      const events = `${path}/events`
      // Bound each transaction. Deterministic event IDs make interrupted batches safe to retry.
      let processed = 0
      for (const id of removals.slice(0, 10)) {
        await api(token, `${events}/${id}`, 'DELETE', undefined, [404, 410])
        delete link.events[id]
        processed++
      }
      for (const event of updates.slice(0, 10 - processed)) {
        const { id, ...body } = event
        const endpoint = `${events}/${id}`
        let saved: Response
        if (link.events[id]) {
          saved = await api(token, endpoint, 'PATCH', body)
        } else {
          const inserted = await api(token, events, 'POST', event, [409])
          saved = inserted.status === 409 ? await api(token, endpoint, 'PATCH', body) : inserted
        }
        const result = await saved.json()
        const received: { method: string; minutes: number }[] = result.reminders?.overrides ?? []
        if (
          result.id !== id ||
          result.reminders?.useDefault !== false ||
          received.length !== event.reminders.overrides.length ||
          !event.reminders.overrides.every((r) =>
            received.some((n) => n.method === r.method && n.minutes === r.minutes),
          )
        )
          throw new CalendarError('Google did not confirm the requested event reminders. Retry sync.')
        link.events[id] = JSON.stringify(event)
        processed++
      }
      await tx`update daymark_private.calendar_links set events=${tx.json(link.events)} where owner=${owner}`
      return reply({ connected: true, remaining: count - processed })
    })
  } catch (err) {
    if (err instanceof CalendarError) return fail(err.message, 502)
    if (err instanceof OAuth2RequestError)
      return fail(`Google authorization failed (${err.code}). Reconnect in Settings & data.`)
    console.error('Calendar operation failed', err instanceof Error ? err.name : 'Unknown error')
    return fail('Calendar service unavailable. Retry from Settings & data.', 503)
  }
})
