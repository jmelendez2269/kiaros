import 'server-only'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { loadTopics } from '@/lib/forecasts/load-topics'
import type { Outcome } from '@/lib/forecasts/reviews'
import { loadStudies } from '@/lib/studies/load-studies'
import { allowedContext, studyProgress, topicsIn, type Answer, type ContextTopic, type SharedContext } from './shared'

/** Fails closed: if the choice can't be read, forecasts stay out. */
export async function includesForecasts(userId: string): Promise<boolean> {
  const { data, error } = await createAdminSupabase().from('context_preferences').select('include_forecasts').eq('user_id', userId).maybeSingle()
  if (error) {
    console.error('[context] preferences unavailable', error.code)
    return false
  }
  return data?.include_forecasts ?? true
}

/** Raw material for one member. Never selects notes, conclusions or reflections. */
export async function loadContextMaterial(userId: string, from: string, to: string, only?: { shared: boolean; forecasts: boolean }) {
  const admin = createAdminSupabase()
  const [topics, reviews, studies] = await Promise.all([
    only && !only.forecasts ? [] : loadTopics(userId, from, to, 400),
    only && !only.forecasts ? null : admin.from('forecast_passage_reviews').select('moment_id,outcome')
      .eq('user_id', userId).not('moment_id', 'is', null).not('outcome', 'is', null).order('created_at').limit(500),
    loadStudies(admin, { userId, columns: 'id,condition_type,condition_key,started,finished,direction,mode,shared', limit: 60 }),
  ])
  const outcome = new Map((reviews?.data ?? []).map((r) => [r.moment_id as string, r.outcome as Outcome]))
  const list = studies.studies.filter((s) => (!only?.shared || s.shared) && s.started <= to && (!s.finished || s.finished >= from))
  const answers: Answer[] = []
  if (list.length)
    for (;;) {
      const { data, error } = await admin.from('study_observations').select('study_id,day,outcome,matched')
        .eq('user_id', userId).in('study_id', list.map((s) => s.id)).gte('day', from).lte('day', to)
        .order('day').order('study_id').range(answers.length, answers.length + 999)
      if (error) { console.error('[context] answers unavailable', error.code); break }
      answers.push(...(data as Answer[]))
      if (data.length < 1000) break
    }
  return { topics: topics.map((t): ContextTopic => ({ ...t, outcome: outcome.get(t.id) ?? null })), studies: list, answers }
}

/** What a model may see for one window. */
export async function loadSharedContext(userId: string, from: string, to: string): Promise<SharedContext> {
  const forecasts = await includesForecasts(userId)
  const m = await loadContextMaterial(userId, from, to, { shared: true, forecasts })
  return allowedContext({
    topics: topicsIn(m.topics, from, to),
    studies: m.studies.map((s) => studyProgress(s, m.answers, from, to)).filter((s) => s.answers > 0).slice(0, 3),
  }, forecasts)
}

/** Removes saved look backs that drew on shared context, after the member withdraws it. */
export async function clearSharedLookBacks(userId: string) {
  const admin = createAdminSupabase()
  for (const table of ['period_reviews', 'sky_cycle_reviews']) {
    const { error } = await admin.from(table).delete().eq('user_id', userId).not('payload->sourceChips->shared', 'is', null)
    if (error) throw Error('Could not clear look backs: ' + error.message)
  }
}
