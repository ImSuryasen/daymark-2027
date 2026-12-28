import { useEffect, useState } from 'react'
import { z } from 'zod'
import { explain, invoke } from './storage'
import type { Entry } from './model'

const requestKey = 'daymark.google.authorization'
const pending = z.object({
  state: z.string().min(1),
  verifier: z.string().min(1),
  owner: z.string(),
  expires: z.number(),
})
const authorization = pending.pick({ state: true, verifier: true }).extend({ url: z.url() })
const status = z.object({ connected: z.boolean(), remaining: z.number().optional() })

async function authorize(owner: string) {
  const { url, state, verifier } = authorization.parse(await invoke({ action: 'authorize' }, 'calendar'))
  const target = new URL(url)
  if (target.origin !== 'https://accounts.google.com')
    throw Error('Unexpected Google authorization URL.')
  if (target.searchParams.get('redirect_uri') !== location.origin + location.pathname)
    throw Error('Connect from the published Daymark site, not the local preview.')
  sessionStorage.setItem(
    requestKey,
    JSON.stringify({ owner, state, verifier, expires: Date.now() + 600000 }),
  )
  location.assign(url)
}

async function finishAuthorization(owner: string) {
  const params = new URLSearchParams(location.search)
  if (!params.has('state') || (!params.has('code') && !params.has('error'))) return
  history.replaceState(null, '', location.pathname)
  const saved = sessionStorage.getItem(requestKey)
  sessionStorage.removeItem(requestKey)
  const result = pending.safeParse(saved && JSON.parse(saved))
  if (
    !result.success ||
    result.data.owner !== owner ||
    result.data.state !== params.get('state') ||
    result.data.expires < Date.now()
  )
    throw Error('Google authorization expired or was opened in another browser. Connect again.')
  if (params.has('error')) throw Error('Google authorization was not granted.')
  const response = status.parse(
    await invoke(
      { action: 'connect', code: params.get('code'), verifier: result.data.verifier },
      'calendar',
    ),
  )
  if (!response.connected) throw Error('Google Calendar was not connected.')
}

export function useCalendar(owner: string | null, rows: Entry[] | undefined) {
  const [connected, setConnected] = useState(false)
  const [working, wait] = useState(false)
  const [error, report] = useState('')
  const [retry, setRetry] = useState(0)
  const schedules = rows
    ?.filter((r) => r.calendar)
    .map((r) => [r.calendar, r.date, r.time, r.title, r.done])
  const signature = JSON.stringify(schedules)
  useEffect(() => {
    if (!owner || signature === undefined) return
    let active = true
    const sync = async () => {
      wait(true)
      report('')
      try {
        await finishAuthorization(owner)
        while (active) {
          const value = status.parse(await invoke({ action: 'sync' }, 'calendar'))
          if (!active) return
          setConnected(value.connected)
          if (!value.remaining) break
        }
      } catch (e) {
        if (active) report(explain(e))
      } finally {
        if (active) wait(false)
      }
    }
    void sync()
    return () => {
      active = false
    }
  }, [owner, signature, retry])

  async function change(action: 'connect' | 'disconnect') {
    if (!owner || working) return
    wait(true)
    report('')
    try {
      if (action === 'connect') await authorize(owner)
      else {
        const value = status.parse(await invoke({ action: 'disconnect' }, 'calendar'))
        setConnected(value.connected)
      }
    } catch (e) {
      report(explain(e))
    } finally {
      wait(false)
    }
  }
  return {
    connected,
    working,
    error,
    change,
    sync: () => setRetry((n) => n + 1),
    scheduled: schedules?.length ?? 0,
  }
}
