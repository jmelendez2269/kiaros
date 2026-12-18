'use server'
import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireActivePlannerAccess, requireOracleAccess } from '@/lib/commerce/access'
import { createServerSupabase } from '@/lib/supabase/server'
import { todayISO } from '@/lib/today/get-today-context'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'

export async function saveConstellation(title: string, topics: string[]) {
  const { userId } = await auth()
  const parsed = z
    .object({
      title: z.string().trim().min(1).max(90),
      topics: z.array(z.string().min(1).max(294)).min(1).max(36),
    })
    .safeParse({ title, topics })
  if (
    !parsed.success ||
    !userId ||
    (await requireActivePlannerAccess(userId)) ||
    (await requireOracleAccess(userId))
  )
    return null
  const db = await createServerSupabase()
  const { data: location } = await db
    .from('user_profiles')
    .select('birth_lat,birth_lng,birth_tz,planner_lat,planner_lng,planner_tz')
    .eq('clerk_user_id', userId)
    .single()
  if (!location) return null
  const { data, error } = await db.rpc('save_constellation', {
    p_title: parsed.data.title,
    p_day: todayISO(resolvePlannerLocation(location).timeZone),
    p_topics: parsed.data.topics.map((t) => 'topic:' + t),
  })
  if (error || !data) return null
  revalidatePath('/insights/mind-map')
  revalidatePath('/insights/connections')
  return 'moment:' + data
}

export async function readPassages(ids: string[]) {
  const { userId } = await auth()
  if (
    !userId ||
    !z.array(z.string().uuid()).min(1).max(5).safeParse(ids).success ||
    (await requireOracleAccess(userId))
  )
    return null
  const db = await createServerSupabase()
  const { data, error } = await db
    .from('oracle_captures')
    .select('id,captured_text,source_role')
    .in('id', ids)
    .eq('include_in_insights', true)
  if (error) return null
  return data.map((c) => {
    const words = String(c.captured_text).trim()
    return {
      id: String(c.id),
      whose: c.source_role === 'user' ? 'Your words' : 'Stelloquy',
      text: words.length > 180 ? words.slice(0, 177) + '…' : words,
    }
  })
}
