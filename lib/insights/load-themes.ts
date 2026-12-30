import type { SupabaseClient } from '@supabase/supabase-js'
import { understoodMap, type EntryThemes, type Understood } from './shared-themes'

/** Saved journal themes through the caller's RLS client. Empty on failure, so keywords take over. */
export async function loadThemes(db: SupabaseClient, userId?: string): Promise<Map<string, Understood>> {
  const rows: EntryThemes[] = []
  for (;;) {
    let q = db.from('journal_entry_themes').select('entry_id,title,themes')
    if (userId) q = q.eq('user_id', userId)
    const { data, error } = await q.order('entry_id').range(rows.length, rows.length + 499)
    if (error) {
      console.error('[themes] load failed', { code: error.code, message: error.message })
      break
    }
    rows.push(...(data as EntryThemes[]))
    if (data.length < 500) break
  }
  return understoodMap(rows)
}
