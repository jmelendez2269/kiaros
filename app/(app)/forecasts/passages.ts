'use server'

import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { createServerSupabase } from '@/lib/supabase/server'
import { todayISO } from '@/lib/today/get-today-context'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { outcomes } from '@/lib/forecasts/reviews'
import { passages, type PassageReview } from '@/lib/forecasts/passages'

const id = z.string().uuid()
const schema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('history'), id }),
  z.object({ op: z.literal('delete'), id, review: id }),
  z.object({ op: z.literal('discovery'), id, title: z.string().trim().min(1).max(180) }),
  z.object({
    op: z.literal('save'),
    id,
    passage: z.string().min(1).max(4000),
    reflection: z.string().trim().max(4000),
    outcome: z.enum(outcomes).nullable(),
  }),
])
type Result = { error?: string; history?: PassageReview[]; moment?: string }
export async function passageAction(input: z.infer<typeof schema>): Promise<Result> {
  const parsed = schema.safeParse(input)
  const { userId } = await auth()
  if (!userId || !parsed.success) return { error: 'Please check the required fields.' }
  const c = parsed.data
  if ((c.op === 'save' || c.op === 'discovery') && (await requireActivePlannerAccess(userId)))
    return { error: 'An active planner is required.' }
  const db = await createServerSupabase()
  const { data: profile } = await db
    .from('user_profiles')
    .select('id,birth_lat,birth_lng,birth_tz,planner_lat,planner_lng,planner_tz')
    .eq('clerk_user_id', userId)
    .single()
  if (!profile) return { error: 'Could not open your profile.' }
  const owner = { user_id: profile.id, forecast_id: c.id }
  const today = todayISO(resolvePlannerLocation(profile).timeZone)
  if (c.op === 'discovery') {
    const result = await db.rpc('link_forecast_discovery', {
      p_forecast: c.id,
      p_title: c.title,
      p_day: today,
    })
    if (result.error || !result.data) return { error: 'Could not link this discovery.' }
    for (const path of [
      '/forecasts',
      '/forecasts/compare',
      '/insights/connections',
      '/insights/mind-map',
      '/insights',
      '/today',
    ])
      revalidatePath(path)
    return { moment: result.data }
  }
  const table = () => db.from('forecast_passage_reviews')
  if (c.op === 'save') {
    if (!c.outcome && !c.reflection) return { error: 'Choose a response or write a reflection.' }
    const { data } = await db
      .from('forecasts')
      .select('note')
      .match({ id: c.id, user_id: profile.id })
      .single()
    if (!data || !passages(data.note).includes(c.passage))
      return { error: 'This passage changed. Refresh before reviewing it.' }
    const { error } = await table().insert({
      ...owner,
      passage: c.passage,
      reviewed_on: today,
      reflection: c.reflection,
      outcome: c.outcome,
    })
    if (error) return { error: 'Could not save this passage review.' }
  } else if (c.op === 'delete') {
    const { error } = await table()
      .delete()
      .match({ ...owner, id: c.review })
      .select('id')
      .single()
    if (error) return { error: 'Could not delete this passage review.' }
  }
  const history: PassageReview[] = []
  for (;;) {
    const { data, error } = await table()
      .select('id,passage,reflection,outcome,created_at,reviewed_on')
      .match(owner)
      .order('created_at', { ascending: false })
      .order('id')
      .range(history.length, history.length + 99)
    if (error)
      return {
        error:
          c.op === 'history'
            ? 'Could not open your passage history.'
            : 'Saved. Reopen passage history to refresh.',
      }
    history.push(...data)
    if (data.length < 100) return { history }
  }
}
