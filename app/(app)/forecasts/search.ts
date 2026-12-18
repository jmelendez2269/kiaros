'use server'

import { auth } from '@clerk/nextjs/server'
import { createServerSupabase } from '@/lib/supabase/server'
import { searchForecast, searchTerms, type ForecastHit } from '@/lib/forecasts/search'

export async function searchForecasts(
  query: string,
): Promise<{ error: string } | { hits: ForecastHit[]; total: number }> {
  if (typeof query !== 'string' || query.length > 160 || query.trim().length < 2)
    return { error: 'Enter 2 to 160 characters.' }
  const terms = searchTerms(query)
  if (!terms.exact.size) return { error: 'Enter a name or keyword.' }
  const { userId } = await auth()
  if (!userId) return { error: 'Sign in to search your library.' }
  const db = await createServerSupabase()
  const { data: profile } = await db.from('user_profiles').select('id').eq('clerk_user_id', userId).single()
  if (!profile) return { error: 'Couldn’t open your profile.' }
  // Page even large libraries without sending full transcripts to the browser.
  const hits: ForecastHit[] = []
  const batch = 64
  for (let start = 0; ; start += batch) {
    const { data, error } = await db
      .from('forecasts')
      .select('id,title,astrologer,channel,video,seconds,note,origin,source_url,cadence,starts,ends')
      .eq('user_id', profile.id)
      .order('starts', { ascending: false })
      .order('id')
      .range(start, start + batch - 1)
    if (error) return { error: 'Couldn’t search your library. Please try again.' }
    for (const row of data) {
      const result = searchForecast(row, terms)
      if (result) hits.push(result)
    }
    if (data.length < batch) break
  }
  hits.sort((a, b) => b.score - a.score)
  return { hits: hits.slice(0, 60), total: hits.length }
}
