import 'server-only'

import { includesForecasts, loadContextMaterial } from '@/lib/context/load'
import { progressLine, studyProgress, topicsIn } from '@/lib/context/shared'
import { isForecastsEnabled } from '@/lib/feature-flags'
import { verdict } from '@/lib/forecasts/reviews'
import { createServerSupabase } from '@/lib/supabase/server'
import type { CrossingRecord } from './crossing'

/** Self-discovery and forecast topics of the closing year, for the member's own eyes. */
export async function loadCrossingRecord(profileId: string, year: number): Promise<CrossingRecord> {
  const from = `${year}-01-01`
  const to = `${year}-12-31`
  try {
    const forecasts = isForecastsEnabled()
    const [material, allowed] = await Promise.all([
      loadContextMaterial(profileId, from, to, { shared: false, forecasts }),
      forecasts ? includesForecasts(profileId) : false,
    ])
    const conclusions = new Map<string, string>()
    if (material.studies.length) {
      // Private conclusions are read through the member's own client.
      const db = await createServerSupabase()
      const { data } = await db.from('personal_studies').select('id, conclusion').eq('user_id', profileId).in('id', material.studies.map((s) => s.id))
      for (const row of data ?? []) if (typeof row.conclusion === 'string' && row.conclusion.trim()) conclusions.set(row.id, row.conclusion.trim())
    }
    const studies = material.studies.map((s) => {
      const p = studyProgress(s, material.answers, from, to)
      return { id: s.id, question: p.question, sky: p.sky, progress: p.answers ? progressLine(p) : `Following ${p.sky}`, open: !s.finished, conclusion: conclusions.get(s.id) ?? null, shared: p.shared, weight: (conclusions.has(s.id) ? 1000 : 0) + p.answers }
    })
      .sort((a, b) => b.weight - a.weight)
      .map(({ weight: _weight, ...s }) => s)
    const topics = topicsIn(material.topics, from, to, 6).map((t) => ({
      id: t.id, title: t.title, astrologer: t.astrologer, when: t.when,
      outcome: t.outcome ? verdict[t.outcome] : null,
      resonated: t.outcome === 'strong' || t.outcome === 'partial',
    }))
    return { studies, topics, forecastsInSuggestions: allowed }
  } catch (err) {
    console.error('[threshold] crossing record unavailable', err instanceof Error ? err.message : err)
    return { studies: [], topics: [], forecastsInSuggestions: false }
  }
}
