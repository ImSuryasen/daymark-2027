import assert from 'node:assert/strict'
import test from 'node:test'
import { AuthClient } from '@supabase/supabase-js'
import { requestVerification } from './storage.ts'

test('both verification requests return to the Pages project without carrying query or hash data', async () => {
  const requests: Request[] = []
  const auth = new AuthClient({
    url: 'https://auth.example.test',
    persistSession: false,
    autoRefreshToken: false,
    fetch: async (input, init) => {
      requests.push(new Request(input, init))
      return Response.json({})
    },
  })
  const site = 'https://example.github.io/daymark-2027/'
  const email = 'signup@example.test'
  await requestVerification(auth, { email, password: 'test-only' }, `${site}?source=invite`)
  await requestVerification(auth, { email, type: 'signup' }, `${site}index.html#error=access_denied`)
  assert.deepEqual(
    requests.map(({ url }) => {
      const target = new URL(url)
      return [target.pathname, target.searchParams.get('redirect_to')]
    }),
    [
      ['/signup', site],
      ['/resend', site],
    ],
  )
  const retry = await requests[1]!.json()
  assert.equal(retry.type, 'signup')
  assert.equal(retry.email, email)
  assert.ok(!('password' in retry))
})
