'use server'
import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createServerSupabase } from '@/lib/supabase/server'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { todayISO } from '@/lib/today/get-today-context'
import { addDays } from '@/lib/reflections/periods'
import type { Preference } from '@/lib/connections/discoveries'

const scope = z.object({
  forecast_date: z.string().date(),
  forecast_span: z.enum(['Day', 'Week', 'Month', 'Year']),
  forecast_kind: z.enum(['story', 'theme', 'sky', 'review', 'upcoming', 'overview', 'memory', 'related']),
  forecast_picks: z.array(z.string().uuid()).max(500).nullable(),
})
export async function setDiscoveryPreference(
  id: string,
  choice: Preference['choice'] | 'clear',
  context?: z.infer<typeof scope>,
) {
  const metadata = scope.optional().safeParse(context)
  if (!metadata.success) return false
  const { userId } = await auth()
  if (
    !userId ||
    !z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .safeParse(id).success ||
    !['pin', 'later', 'hide', 'clear'].includes(choice)
  )
    return false
  const db = await createServerSupabase()
  const { data: profile } = await db
    .from('user_profiles')
    .select('id,birth_lat,birth_lng,birth_tz,planner_lat,planner_lng,planner_tz')
    .eq('clerk_user_id', userId)
    .single()
  if (!profile) return false
  const key = { user_id: profile.id, discovery_id: id }
  const table = db.from('discovery_preferences')
  const { error } =
    choice === 'clear'
      ? await table.delete().match(key)
      : await table.upsert(
          {
            ...key,
            ...metadata.data,
            choice,
            revisit:
              choice === 'later' ? addDays(todayISO(resolvePlannerLocation(profile).timeZone), 7) : null,
          },
          { onConflict: 'user_id,discovery_id' },
        )
  if (error) return false
  if (context) revalidatePath('/forecasts/compare')
  else revalidatePath('/insights')
  return true
}
