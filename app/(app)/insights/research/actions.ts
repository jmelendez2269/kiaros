'use server'
import { logStudyError } from '@/lib/studies/load-studies'
import { clearSharedLookBacks } from '@/lib/context/load'
import { measure } from '@/lib/studies/measure'
import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireActivePlannerAccess, requireOracleAccess } from '@/lib/commerce/access'
import { createServerSupabase } from '@/lib/supabase/server'
import { todayISO } from '@/lib/today/get-today-context'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { addDays } from '@/lib/reflections/periods'
import { validCondition } from '@/lib/studies/model'
import { conditionFor } from '@/lib/studies/sky'
import { profileChart } from '@/lib/forecasts/day-sky'
import type { Planet } from '@/types/blueprint'
const id = z.string().uuid(),
  day = z.string().date()
const schema = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('start'),
    title: z.string().trim().min(1).max(180),
    type: z.string(),
    key: z.string(),
    direction: z.enum(['more', 'less', 'unknown']),
    metric: z.enum(['binary', 'rating', 'minutes', 'mood', 'energy', 'count']).default('binary'),
    threshold: z.number().int().nullable().optional(),
    start: day,
    pattern: id.optional(),
    forecast: id.optional(),
    mode: z.enum(['compare', 'reflect']).optional(),
  }),
  z.object({
    op: z.literal('log'),
    value: z.number().int().nullable().optional(),
    id,
    day,
    outcome: z.enum(['yes', 'no', 'unsure']),
    note: z.string().trim().max(1000),
  }),
  z.object({ op: z.literal('quick'), id, day, outcome: z.enum(['yes', 'no', 'unsure']) }),
  z.object({ op: z.literal('save'), id, text: z.string().trim().max(180) }),
  z.object({ op: z.literal('share'), id }),
  z.object({ op: z.literal('include'), id, on: z.boolean() }),
  z.object({ op: z.literal('erase'), id, day }),
  z.object({ op: z.literal('finish'), id, finished: z.boolean() }),
  z.object({ op: z.literal('delete'), id }),
])
export async function studyAction(
  input: z.infer<typeof schema>,
): Promise<{ error: string } | { id: string }> {
  const parsed = schema.safeParse(input)
  const { userId } = await auth()
  if (!userId || !parsed.success) return { error: 'Check the question and date.' }
  const c = parsed.data
  if (!['delete', 'erase'].includes(c.op) && !(c.op === 'include' && !c.on) && (await requireActivePlannerAccess(userId)))
    return { error: 'An active planner is required.' }
  const db = await createServerSupabase()
  const { data: profile, error: profileError } = await db
    .from('user_profiles')
    .select(
      'id,natal_chart,birth_date,birth_time,birth_time_unknown,house_system,birth_lat,birth_lng,birth_tz,planner_lat,planner_lng,planner_tz',
    )
    .eq('clerk_user_id', userId)
    .single()
  if (profileError) logStudyError('profile lookup', profileError)
  if (!profile) return { error: 'Could not open your profile.' }
  const user_id = profile.id,
    today = todayISO(resolvePlannerLocation(profile).timeZone)
  let saved: string
  if (c.op === 'start') {
    if (!validCondition(c.type, c.key) || c.start > today || c.start < addDays(today, -90))
      return { error: 'Choose a valid sky condition and a start date in the last 90 days.' }
    const natal =
      c.type === 'aspect'
        ? profileChart(profile)?.[c.key.split(':')[2].toLowerCase() as Lowercase<Planet>]?.longitude
        : null
    if (c.type === 'aspect' && !Number.isFinite(natal))
      return { error: 'Complete your birth chart before tracking this transit.' }
    if (c.pattern) {
      if (await requireOracleAccess(userId))
        return { error: 'Stelloquy access is required to link a pattern.' }
      const { data } = await db
        .from('user_pattern_insights')
        .select('id')
        .match({ user_id, id: c.pattern, pattern_type: c.type, pattern_key: c.key })
        .maybeSingle()
      if (!data) return { error: 'This pattern is no longer available.' }
    }
    if (c.metric !== 'binary' && !measure(c.metric, c.threshold, c.threshold))
      return { error: 'Check your comparison threshold.' }
    const { data, error } = await db.rpc('start_research', {
      p_metric: c.metric,
      p_threshold: c.metric === 'binary' ? null : c.threshold,
      p_title: c.title,
      p_type: c.type,
      p_key: c.key,
      p_direction: c.direction,
      p_start: c.start,
      p_pattern: c.pattern ?? null,
      p_natal: natal,
    })
    if (error) logStudyError('start', error)
    if (error || !data) return { error: 'Could not create the study. Try again.' }
    saved = data
    if (c.mode === 'reflect') {
      const mode = await db.from('personal_studies').update({ mode: 'reflect' }).match({ user_id, id: data })
      if (mode.error) logStudyError('set mode', mode.error)
    }
    if (c.forecast) {
      // The connection's own checks keep this inside the member's records.
      const link = await db.from('personal_connections').insert({ user_id, a: 'moment:' + data, b: 'take:' + c.forecast })
      if (link.error) logStudyError('forecast link', link.error)
    }
  } else {
    const { data: study } = await db
      .from('personal_studies')
      .select('*')
      .match({ user_id, id: c.id })
      .single()
    if (!study) return { error: 'This study is unavailable.' }
    saved = c.id
    let result
    if ((c.op === 'include' && !c.on) || (c.op === 'delete' && study.shared)) {
      try { await clearSharedLookBacks(user_id) } catch { return { error: 'Could not save your changes. Please retry.' } }
    }
    if (c.op === 'include')
      result = await db.from('personal_studies').update({ shared: c.on }).match({ user_id, id: c.id }).select('id').single()
    else if (c.op === 'save')
      result = await db
        .from('personal_studies')
        .update({ conclusion: c.text })
        .match({ user_id, id: c.id })
        .select('id')
        .single()
    else if (c.op === 'share') {
      result = await db.rpc('share_research', { p_id: c.id, p_day: today })
      if (result.data) saved = result.data
    } else if (c.op === 'delete')
      result = await db
        .from('personal_moments')
        .delete()
        .match({ id: c.id, user_id, kind: 'Study' })
        .select('id')
        .single()
    else if (c.op === 'finish')
      result = await db
        .from('personal_studies')
        .update({ finished: c.finished ? today : null })
        .match({ id: c.id, user_id })
        .select('id')
        .single()
    else if (c.op === 'erase')
      result = await db
        .from('study_observations')
        .delete()
        .match({ user_id, study_id: c.id, day: c.day })
        .select('day')
        .single()
    else {
      if (study.finished || c.day < study.started || c.day > today)
        return { error: 'Choose a day from the start of an active study through today.' }
      const matched = conditionFor(study)(c.day)
      if (c.op === 'quick') {
        if (study.metric !== 'binary' || c.day !== today)
          return { error: 'Open this study to record a measurement.' }
        result = await db
          .from('study_observations')
          .insert({ user_id, study_id: c.id, day: c.day, outcome: c.outcome, matched })
      } else {
        let value = null,
          outcome = c.outcome
        if (study.metric !== 'binary' && c.outcome !== 'unsure') {
          value = c.value
          if (study.metric === 'energy') {
            const log = await db
              .from('daily_logs')
              .select('energy_level')
              .match({ user_id, log_date: c.day })
              .maybeSingle()
            value = log.data?.energy_level
          }
          const measured = measure(study.metric, study.threshold, value)
          if (!measured) return { error: 'Enter a valid measurement or record Unsure.' }
          outcome = measured
        }
        result = await db
          .from('study_observations')
          .upsert(
            { user_id, study_id: c.id, day: c.day, outcome, note: c.note, matched, value },
            { onConflict: 'user_id,study_id,day' },
          )
      }
    }
    if (result.error) logStudyError(c.op, result.error)
    if (result.error) return { error: 'Could not save your changes. Please retry.' }
  }
  for (const path of ['/journal', '/today', '/insights', '/insights/research', '/insights/connections'])
    revalidatePath(path)
  return { id: saved }
}
