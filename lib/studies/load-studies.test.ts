import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import { loadStudies } from './load-studies'

function client(tables: Record<string, unknown[] | { code: string; message: string } | undefined>, seen: URL[] = []) {
  return createClient('http://localhost:54321', 'test', {
    auth: { persistSession: false },
    global: {
      fetch: async (input) => {
        const url = new URL(String(input))
        seen.push(url)
        const body = tables[url.pathname.split('/').pop()!]
        return new Response(JSON.stringify(body), {
          status: Array.isArray(body) ? 200 : 400,
          headers: { 'content-type': 'application/json' },
        })
      },
    },
  })
}

test('studies and titles load separately, without an embedded join', async () => {
  const seen: URL[] = []
  const { studies, error } = await loadStudies(
    client({ personal_studies: [{ id: 'a' }, { id: 'gone' }], personal_moments: [{ id: 'a', title: 'Rested?' }] }, seen),
    { activeOn: '2027-01-05', limit: 3 },
  )
  assert.equal(error, null)
  assert.deepEqual(studies, [{ id: 'a', title: 'Rested?' }])
  assert.ok(seen.every((u) => !u.searchParams.get('select')!.includes('(')))
  assert.equal(seen[0].searchParams.get('finished'), 'is.null')
  assert.equal(seen[0].searchParams.get('limit'), '3')
})

test('a failed read is logged with its code', async (t) => {
  const log = t.mock.method(console, 'error', () => {})
  const failure = { code: '42501', message: 'permission denied' }
  for (const tables of [
    { personal_studies: failure },
    { personal_studies: [{ id: 'a' }], personal_moments: failure },
  ]) {
    const { error } = await loadStudies(client(tables))
    assert.equal(error?.code, '42501')
  }
  assert.equal(log.mock.callCount(), 2)
  assert.deepEqual(log.mock.calls[0].arguments[1], failure)
})
