import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { kind, type Item } from './model'
import { isGenericMemoryLabel, memoryName } from './memory-name'

/** Replace generic connection labels with the member's own words. */
export async function nameConnectionItems(db: SupabaseClient, items: Item[]): Promise<Item[]> {
  const entryIds = items.filter((item) => kind(item.key) === 'entry' && isGenericMemoryLabel(item.label)).map((item) => item.key.slice(6))
  const captureIds = items.filter((item) => kind(item.key) === 'capture').map((item) => item.key.slice(8))
  if (!entryIds.length && !captureIds.length) return items

  const [entries, captures] = await Promise.all([
    entryIds.length
      ? db.from('journal_entries').select('id,title,body').in('id', entryIds).eq('include_in_insights', true)
      : Promise.resolve({ data: [] as { id: string; title: string | null; body: string }[] }),
    captureIds.length
      ? db.from('oracle_captures').select('id,captured_text').in('id', captureIds).eq('include_in_insights', true)
      : Promise.resolve({ data: [] as { id: string; captured_text: string }[] }),
  ])

  const entryNames = new Map(
    (entries.data ?? []).map((entry) => [
      entry.id,
      memoryName({ id: entry.id, title: entry.title, body: entry.body, fallback: 'Journal entry' }),
    ]),
  )
  const captureNames = new Map(
    (captures.data ?? []).map((capture) => [
      capture.id,
      memoryName({ id: capture.id, title: null, body: capture.captured_text, fallback: 'Saved conversation' }),
    ]),
  )

  return items.map((item) => {
    if (kind(item.key) === 'entry' && entryNames.has(item.key.slice(6))) {
      return { ...item, label: entryNames.get(item.key.slice(6))! }
    }
    if (kind(item.key) === 'capture' && captureNames.has(item.key.slice(8))) {
      return { ...item, label: captureNames.get(item.key.slice(8))! }
    }
    return item
  })
}
