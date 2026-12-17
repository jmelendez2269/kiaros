'use server'
import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireActivePlannerAccess, requireOracleAccess } from '@/lib/commerce/access'
import { createServerSupabase } from '@/lib/supabase/server'
import { oracleOnly, kinds } from '@/lib/connections/model'
const key = z.string().min(1).max(300)
const id = z.string().uuid()
const schema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('connect'), a: key, b: key }),
  z.object({ op: z.literal('unlink'), id }),
  z.object({ op: z.literal('forget'), id }),
  z.object({
    op: z.literal('capture'),
    title: z.string().trim().min(1).max(180),
    kind: z.enum(kinds),
    day: z.string().date(),
    energy: z.number().int().min(1).max(5).nullable(),
  }),
])
export async function updateConnections(input: z.infer<typeof schema>) {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { error: 'Check the dates and required fields.' }
  const c = parsed.data
  const { userId } = await auth()
  if (!userId) return { error: 'Sign in again.' }
  if ((c.op === 'connect' || c.op === 'capture') && (await requireActivePlannerAccess(userId)))
    return { error: 'An active planner is required.' }
  const db = await createServerSupabase()
  const { data: profile } = await db.from('user_profiles').select('id').eq('clerk_user_id', userId).single()
  if (!profile) return { error: 'Could not find your profile.' }
  const user_id = profile.id
  let result
  if (c.op === 'connect') {
    if (c.a === c.b) return { error: 'Choose two different items.' }
    if ([c.a, c.b].some(oracleOnly) && (await requireOracleAccess(userId)))
      return { error: 'Stelloquy access is required.' }
    result = await db.from('personal_connections').insert({ user_id, a: c.a, b: c.b }).select('id').single()
  } else if (c.op === 'capture') {
    const { op, ...moment } = c
    result = await db
      .from('personal_moments')
      .insert({ user_id, ...moment })
      .select('id')
      .single()
  } else {
    const remove = c.op === 'forget'
      ? db.from('personal_moments').delete().neq('kind','Study')
      : db.from('personal_connections').delete()
    result = await remove.match({ user_id, id: c.id }).select('id').single()
  }
  if (result.error)
    return {
      error:
        result.error.code === '23505'
          ? 'Already connected.'
          : 'Unable to save. Check that both items are still available.',
    }
  for (const p of [
    '/forecasts',
    '/forecasts/compare',
    '/insights',
    '/insights/connections',
    '/insights/map',
    '/journal/patterns',
    '/insights/mind-map',
  ])
    revalidatePath(p)
  return { id: result.data.id as string }
}
