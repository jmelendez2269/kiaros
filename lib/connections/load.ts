import 'server-only'
import { cache } from 'react'
import { createServerSupabase } from '@/lib/supabase/server'
import { isForecastsEnabled } from '@/lib/feature-flags'
import type { Edge, Item } from './model'
import type { Sky, Preference } from './discoveries'

// Fetch complete pages so an older connection does not disappear at the REST row cap.
async function rows<T>(table: string, fields: string, sort: string) {
  const db = await createServerSupabase()
  const all: T[] = []
  for (;;) {
    const { data, error } = await db
      .from(table)
      .select(fields)
      .order(sort)
      .range(all.length, all.length + 499)
    if (error) throw new Error('Could not read connections: ' + error.code)
    all.push(...(data as unknown as T[]))
    if (data.length < 500) return all
  }
}
export const loadEdges = cache(() => rows<Edge>('personal_connections', 'id,a,b', 'id'))
export const loadItems = cache(async () => {
  const items = await rows<Item>('connection_items', 'key,label,day,detail', 'key')
  return isForecastsEnabled() ? items : items.filter((i) => !i.key.startsWith('take:'))
})
export const loadSkies = cache(() =>
  rows<Sky>('connection_skies', 'id,entry_date,lunar_phase,lunar_sign,aspects', 'id'),
)
export const loadPreferences = cache(() =>
  rows<Preference>('discovery_preferences', 'discovery_id,choice,revisit', 'discovery_id'),
)
