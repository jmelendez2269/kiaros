import 'server-only'
import { loadSkies } from '@/lib/connections/load'
import { createServerSupabase } from '@/lib/supabase/server'
import { addDays } from '@/lib/reflections/periods'
import type { Study } from './model'
import { journalSuggestions } from './suggestions'

// Call only after the same access check as Patterns. Keep journal text on the server.
export async function loadSuggestions(today: string, studies: Study[], pattern?: string) {
  const db = await createServerSupabase()
  let query = db.from('user_pattern_insights').select('id,pattern_type,pattern_key')
  if (pattern) query = query.eq('id', pattern)
  const [patterns, entries, skies] = await Promise.all([
    query,
    db.from('journal_entries')
      .select('id,entry_date,lunar_phase,lunar_sign,title,body,mood_tag')
      .eq('include_in_insights', true)
      .gte('entry_date', addDays(today, -364)).lte('entry_date', today)
      .order('entry_date', { ascending: false }).order('id').limit(365),
    loadSkies(),
  ])
  if (!patterns.data || !entries.data) return []
  return journalSuggestions(entries.data, patterns.data, skies, today, studies)
}
