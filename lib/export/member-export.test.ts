/** Run: npx tsx --test lib/export/member-export.test.ts */
import { it } from 'node:test'
import assert from 'node:assert/strict'
import { EXPORT_TABLES, PAGE_SIZE, exportChunks, patternTable, readAll, type ReadPage } from './member-export'

const table = { table: 'journal_entries', order: ['id'] }

it('reads every page and drops internal fields', async () => {
  const rows = Array.from({ length: PAGE_SIZE + 3 }, (_, id) => ({ id, user_id: 'a', lease_token: 'x' }))
  const read: ReadPage = async (_t, _u, from, to) => ({ rows: rows.slice(from, to + 1) })
  const out = await readAll(read, table, 'a')
  assert.equal(out?.length, PAGE_SIZE + 3)
  assert.deepEqual(out?.[0], { id: 0 })
})

it('refuses a row that belongs to someone else', async () => {
  await assert.rejects(readAll(async () => ({ rows: [{ id: 1, user_id: 'b' }] }), table, 'a'))
})

it('lists each table once and keeps gated pattern text out', () => {
  assert.equal(new Set(EXPORT_TABLES.map((t) => t.table)).size, EXPORT_TABLES.length)
  assert.ok(!patternTable(false).columns?.includes('summary'))
  for (const t of EXPORT_TABLES) if (t.columns) assert.ok(t.columns.includes('user_id'))
})

it('writes one valid document and names missing tables', async () => {
  let text = ''
  for await (const c of exportChunks({ exported_at: 'now' }, [
    { name: 'a', load: async () => [1] },
    { name: 'b', load: async () => null },
    { name: 'c', load: async () => ({}) },
  ])) text += c
  const doc = JSON.parse(text)
  assert.deepEqual(doc.data, { a: [1], c: {} })
  assert.deepEqual(doc.unavailable, ['b'])
  assert.equal(doc.complete, true)
})
