'use server'
import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { createServerSupabase } from '@/lib/supabase/server'
import { todayISO } from '@/lib/today/get-today-context'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { isForecastsEnabled } from '@/lib/feature-flags'
import { outcomes } from '@/lib/forecasts/reviews'
import { getForecast, linkToLibrary } from '@/lib/forecasts/service'

const id = z.string().uuid()
const schema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('review'), id, outcome: z.enum(outcomes).nullable(), reflection: z.string().trim().max(4000) }),
  z.object({ op: z.literal('forget'), id }),
])

/** Records what happened with one forecast topic. The reflection stays private. */
export async function topicAction(input: z.infer<typeof schema>): Promise<{ error: string } | { id: string }> {
  const parsed = schema.safeParse(input)
  const { userId } = await auth()
  if (!userId || !parsed.success || !isForecastsEnabled()) return { error: 'Check what you entered and try again.' }
  const c = parsed.data
  if (c.op === 'review' && (await requireActivePlannerAccess(userId))) return { error: 'An active planner is required.' }
  const db = await createServerSupabase()
  const { data: profile } = await db
    .from('user_profiles')
    .select('id,birth_lat,birth_lng,birth_tz,planner_lat,planner_lng,planner_tz')
    .eq('clerk_user_id', userId)
    .single()
  if (!profile) return { error: 'Could not open your profile.' }
  const user_id = profile.id as string
  let result
  if (c.op === 'forget') {
    result = await db.from('forecast_passage_reviews').delete().match({ user_id, id: c.id }).select('id').single()
  } else {
    if (!c.outcome && !c.reflection) return { error: 'Choose how it went or write what happened.' }
    const { data: topic } = await db.from('forecast_moments').select('id,forecast_id,title,take').match({ user_id, id: c.id }).maybeSingle()
    if (!topic) return { error: 'This topic is no longer available.' }
    const found = await getForecast(user_id, topic.forecast_id)
    const libraryId = found.success ? await linkToLibrary(user_id, found.data.forecast) : null
    if (!libraryId) return { error: 'Could not save this. Please try again.' }
    result = await db
      .from('forecast_passage_reviews')
      .insert({
        user_id, forecast_id: libraryId, moment_id: topic.id,
        passage: [topic.title, topic.take].filter(Boolean).join(' — ').slice(0, 4000),
        reviewed_on: todayISO(resolvePlannerLocation(profile).timeZone),
        outcome: c.outcome, reflection: c.reflection,
      })
      .select('id')
      .single()
  }
  if (result.error) {
    console.error('[forecasts] topic review failed', { code: result.error.code, message: result.error.message })
    return { error: 'Could not save this. Please try again.' }
  }
  for (const path of ['/forecasts', '/forecasts/compare', '/reviews']) revalidatePath(path)
  return { id: result.data.id as string }
}
