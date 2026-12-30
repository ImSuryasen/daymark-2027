import {
  InteractionRequiredAuthError,
  PublicClientApplication,
  type IPublicClientApplication,
} from '@azure/msal-browser'
import { syncTasks } from './todo'
import type { Entry } from './model'

const clientId = import.meta.env.VITE_MICROSOFT_CLIENT_ID
const api = 'https://graph.microsoft.com/v1.0'
const binding = 'daymark.microsoft.todo'
const scopes = ['Tasks.ReadWrite']
let client: Promise<IPublicClientApplication> | undefined

function application() {
  if (!clientId)
    throw Error('Microsoft sign-in is not configured on this deployment. Contact the site owner.')
  client ??= PublicClientApplication.createPublicClientApplication({
    auth: {
      clientId,
      authority: 'https://login.microsoftonline.com/consumers',
      redirectUri: new URL('redirect.html', location.href).href,
    },
    cache: { cacheLocation: 'sessionStorage' },
  })
  return client
}

function linkedAccount(ms: IPublicClientApplication, owner: string) {
  const account = ms.getActiveAccount()
  return account && sessionStorage.getItem(binding) === `${owner}:${account.homeAccountId}`
    ? account
    : null
}

export async function accountName(owner: string) {
  if (!clientId) return null
  const account = linkedAccount(await application(), owner)
  return account ? account.username || 'Personal Microsoft account' : null
}

export async function signIn(owner: string) {
  const ms = await application()
  const { account } = await ms.loginPopup({ scopes, prompt: 'select_account' })
  ms.setActiveAccount(account)
  sessionStorage.setItem(binding, `${owner}:${account.homeAccountId}`)
  return account.username || 'Personal Microsoft account'
}

export async function disconnect() {
  sessionStorage.removeItem(binding)
  if (client) await (await client).clearCache()
}

async function connect(owner: string, scope: string) {
  const ms = await application()
  const account = linkedAccount(ms, owner)
  const todo = scope === scopes[0]
  if (todo && !account) throw Error('Sign in to Microsoft To Do to sync your selected entries.')
  const request = { scopes: [scope] }
  const auth = account
    ? await ms.acquireTokenSilent({ ...request, account }).catch((error) => {
        if (!(error instanceof InteractionRequiredAuthError)) throw error
        if (todo) throw Error('Microsoft needs your permission again. Sign in to resume To Do sync.')
        return ms.acquireTokenPopup({ ...request, account })
      })
    : await ms.loginPopup({ ...request, prompt: 'select_account' })
  return async (path: string, method = 'GET', body?: string, mime = 'application/json') => {
    if (todo && linkedAccount(ms, owner)?.homeAccountId !== account?.homeAccountId)
      throw Error('The connected Microsoft account changed. Sync again.')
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
    if (!response.ok) {
      const operation = !todo
        ? 'OneDrive'
        : method === 'POST'
          ? 'Create task'
          : method === 'PATCH'
            ? 'Update task'
            : url.includes('/tasks')
              ? 'Read tasks'
              : 'Find Tasks list'
      const details = response.headers.get('content-type')?.includes('application/json')
        ? (await response.json()).error
        : null
      const reason = [details?.code, details?.message].filter(Boolean).join(': ')
      throw Error(
        `${operation} (Microsoft ${response.status}): ${reason || response.statusText || 'Request failed'}`,
      )
    }
    return response
  }
}

export async function sync(owner: string, rows: Entry[], pull: boolean) {
  return syncTasks(rows, await connect(owner, 'Tasks.ReadWrite'), pull)
}

export async function drive(owner: string, csv?: string) {
  const graph = await connect(owner, 'Files.ReadWrite.AppFolder')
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
