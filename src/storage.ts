import { createClient, type GoTrueClient } from '@supabase/supabase-js'
import Papa from 'papaparse'
import { z } from 'zod'
import { schema, empty, type Entry, type Data } from './model'

const url = import.meta.env?.VITE_SUPABASE_URL
const key = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY
export const db = url && key ? createClient(url, key) : null

export function requestVerification(
  auth: GoTrueClient,
  request: { email: string; password: string } | { email: string; type: 'signup' },
  pageUrl = location.href,
) {
  // A cross-origin Referer sends only the GitHub Pages origin, losing the project path.
  const options = { emailRedirectTo: new URL('./', pageUrl).href }
  return 'password' in request
    ? auth.signUp({ ...request, options })
    : auth.resend({ ...request, options })
}

export type Snapshot = { data: Data; revision: number }
export async function load(owner: string): Promise<Snapshot> {
  if (!db) throw Error('Supabase is not configured.')
  const { data, error } = await db
    .from('planners')
    .select('revision,data')
    .eq('owner', owner)
    .maybeSingle()
  if (error) throw error
  return data
    ? { revision: data.revision, data: schema.parse(data.data) }
    : { data: empty(), revision: 0 }
}
export async function save(owner: string, revision: number, data: Data): Promise<Snapshot> {
  if (!db) throw Error('Supabase is not configured.')
  const payload = { data: schema.parse(data), revision: revision + 1 }
  const table = db.from('planners')
  const update = revision
    ? table.update(payload).eq('owner', owner).eq('revision', revision)
    : table.insert({ ...payload, owner })
  const result = await update.select('revision').maybeSingle()
  if (result.error && result.error.code !== '23505') throw result.error
  if (!result.data)
    throw Error('Not saved: another device updated your planner. Reload before retrying.')
  return payload
}
export const explain = (e: unknown) =>
  e instanceof z.ZodError
    ? e.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .slice(0, 3)
        .join('; ')
    : e instanceof Error
      ? e.message
      : String(e)
export function download(name: string, content: string | Blob) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    typeof content === 'string'
      ? new Blob([content], { type: name.endsWith('.csv') ? 'text/csv' : 'application/json' })
      : content,
  )
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
const originalFields = [
  'id',
  'kind',
  'title',
  'date',
  'category',
  'amount',
  'target',
  'notes',
  'priority',
  'time',
  'done',
  'archived',
  'period',
  'days',
  'checks',
  'end',
  'remote',
  'synced',
] as const
const financeNumbers = ['limit', 'statementDay', 'dueDay', 'quantity', 'price'] as const
const ledgerFields = [
  ...originalFields,
  'accountId',
  'toId',
  'holdingId',
  'method',
  'symbol',
  'exchange',
  'sip',
  ...financeNumbers,
] as const
const datedFields = [...ledgerFields, 'dueDate'] as const
const fields = [...datedFields, 'noteFormat'] as const
export function financeCSV(rows: Entry[]) {
  const data = rows
    .filter((r) => r.area === 'Finance')
    .map((r) =>
      fields.map((k) =>
        k === 'noteFormat' ? JSON.stringify(r.noteFormat) : Array.isArray(r[k]) ? r[k].join('|') : r[k],
      ),
    )
  return '\uFEFF' + Papa.unparse({ fields: [...fields], data }, { escapeFormulae: true })
}
export function readFinance(csv: string) {
  const result = Papa.parse<Record<string, string>>(csv, {
    header: true,
    skipEmptyLines: true,
    delimiter: ',',
  })
  if (
    result.errors.length ||
    ![
      fields.join(','),
      datedFields.join(','),
      ledgerFields.join(','),
      originalFields.join(','),
    ].includes(result.meta.fields?.join(',') ?? '')
  )
    throw Error('Use a Daymark finance CSV with the original columns.')
  const rows = result.data.map((row) => {
    const values = Object.fromEntries(
      Object.entries(row)
        .filter(([, v]) => v !== '')
        .map(([k, v]) => [k, v.replace(/^'(?=[=+\-@\t\r])/, '')]),
    )
    if (
      !values.id ||
      !values.amount ||
      !['true', 'false'].includes(values.done ?? '') ||
      !['true', 'false'].includes(values.archived ?? '')
    )
      throw Error('Check CSV IDs, amounts and true/false fields.')
    if (values.sip && !['true', 'false'].includes(values.sip)) throw Error('Check CSV SIP flags.')
    return {
      ...values,
      noteFormat: values.noteFormat ? JSON.parse(values.noteFormat) : undefined,
      ...Object.fromEntries(
        financeNumbers.filter((k) => values[k] !== undefined).map((k) => [k, Number(values[k])]),
      ),
      sip: values.sip === undefined ? undefined : values.sip === 'true',
      area: 'Finance',
      amount: Number(values.amount),
      target: values.target ? Number(values.target) : undefined,
      done: values.done === 'true',
      archived: values.archived === 'true',
      days: values.days?.split('|').map(Number),
      checks: values.checks?.split('|'),
    }
  })
  return schema.parse({ version: 1, rows }).rows
}
const foods = z.array(z.object({ name: z.string(), kcal: z.number(), fdcId: z.number() }))
export async function invoke(body: object, service = 'assistant') {
  if (!db) throw Error('Configure Supabase and sign in to use this service.')
  const { data, error } = await db.functions.invoke(service, { body })
  if (error) {
    if (error.context instanceof Response) throw Error(`Service error: ${await error.context.text()}`)
    throw error
  }
  return data
}
export const lookup = async (query: string) => foods.parse(await invoke({ query }))
export async function advise(question: string, area: string, rows: Entry[], history: Data['chats']) {
  const records = rows.map(({ kind, date, title, category, notes, amount, target, done }) => ({
    kind,
    date,
    title,
    category,
    notes,
    amount,
    target,
    done,
  }))
  return invoke({
    question,
    area,
    records,
    history: history.slice(-4).map(({ question, answer }) => ({ question, answer })),
  })
}
