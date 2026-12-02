/**
 * Unit tests for the ChatGPT memory import (paste-in): output cleanup,
 * request validation, and Stelloquy recall selection.
 */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  dedupeExtractedMemories,
  MAX_ITEMS_PER_IMPORT,
  MAX_MEMORY_CHARS,
  saveRequestSchema,
  updateRequestSchema,
  type ExtractedMemory,
} from '../lib/memory-import/types.ts'
import {
  MAX_IMPORTED_IN_PROMPT,
  selectImportedMemoriesForPrompt,
  type ImportedRecallRow,
} from '../lib/memory-import/recall-selection.ts'

console.log('=== Memory import tests ===\n')

const fact = (body: string, extra: Partial<ExtractedMemory> = {}): ExtractedMemory => ({
  body,
  category: 'identity',
  sensitive: false,
  ...extra,
})

{
  const out = dedupeExtractedMemories([
    fact('You live in Austin.'),
    fact('  you live   in austin  '),
    fact('   '),
    fact('Your sister is called Maya.', { category: 'relationships' }),
  ])
  assert.deepEqual(out.map((m) => m.body), ['You live in Austin.', 'Your sister is called Maya.'])
  console.log('✓ duplicates (case and spacing) and empty facts are dropped')
}

{
  const out = dedupeExtractedMemories([fact('x'.repeat(MAX_MEMORY_CHARS + 50))])
  assert.equal(out[0].body.length, MAX_MEMORY_CHARS)
  const many = dedupeExtractedMemories(
    Array.from({ length: MAX_ITEMS_PER_IMPORT + 20 }, (_, i) => fact(`Fact ${i}`)),
  )
  assert.equal(many.length, MAX_ITEMS_PER_IMPORT)
  console.log('✓ over-long facts are trimmed and the count is capped')
}

{
  assert.equal(saveRequestSchema.safeParse({ items: [] }).success, false)
  assert.equal(
    saveRequestSchema.safeParse({
      items: [{ body: 'ok', category: 'not-a-category', sensitive: false, include_in_stelloquy: true }],
    }).success,
    false,
  )
  assert.equal(
    saveRequestSchema.safeParse({
      items: [{ body: 'You meditate daily.', category: 'spiritual', sensitive: false, include_in_stelloquy: true }],
    }).success,
    true,
  )
  assert.equal(updateRequestSchema.safeParse({}).success, false)
  assert.equal(updateRequestSchema.safeParse({ include_in_stelloquy: false }).success, true)
  console.log('✓ save and update requests are validated')
}

const row = (id: string, score: number, body = `body ${id}`): ImportedRecallRow => ({
  id,
  body,
  category: 'work',
  occurred_on: null,
  created_at: '2026-12-01T10:00:00Z',
  score,
})

{
  assert.deepEqual(selectImportedMemoriesForPrompt([row('a', 0.01)]), [])
  console.log('✓ low-relevance facts recall nothing')
}

{
  const out = selectImportedMemoriesForPrompt([row('a', 0.2), row('b', 0.9), row('c', 0.5)])
  assert.equal(out.length, MAX_IMPORTED_IN_PROMPT)
  assert.deepEqual(out.map((m) => m.id), ['b', 'c'])
  assert.equal(out[0].imported_on, '2026-12-01')
  console.log('✓ highest scores win, capped at the imported-memory share')
}

{
  const out = selectImportedMemoriesForPrompt([row('long', 0.9, 'x'.repeat(950)), row('short', 0.4)])
  assert.deepEqual(out.map((m) => m.id), ['short'])
  console.log('✓ a fact that does not fit the size budget is skipped')
}

{
  const sql = await readFile(new URL('../supabase/migrations/0061_imported_memories.sql', import.meta.url), 'utf8')
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.recall_imported_memories\(uuid, text\) FROM anon, authenticated/)
  assert.match(sql, /m\.include_in_stelloquy = true/)
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/)
  console.log('✓ migration locks the recall function and filters on consent')
}

console.log('\nAll memory import tests passed.')
