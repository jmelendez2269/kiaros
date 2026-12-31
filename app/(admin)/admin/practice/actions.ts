'use server'

import { currentUser } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { isPracticeEnabled } from '@/lib/practice/flag'
import { uuidSchema } from '@/lib/practice/schema'

async function adminDb() {
  if (!isPracticeEnabled()) return null
  const user = await currentUser()
  if (user?.publicMetadata?.isAdmin !== true) return null
  return createAdminSupabase()
}

export async function decidePracticeAction(profileId: string, decision: 'approved' | 'declined' | 'suspended'): Promise<{ error?: string }> {
  if (!uuidSchema.safeParse(profileId).success) return { error: 'That application is no longer here.' }
  const db = await adminDb()
  if (!db) return { error: 'Practice review is unavailable.' }
  const { data: profile } = await db.from('practice_profiles').select('id, display_name, pending_name, status').eq('id', profileId).maybeSingle()
  if (!profile) return { error: 'That application is no longer here.' }
  if (decision === 'approved') {
    const name = (profile.pending_name || profile.display_name || '').trim()
    const { error } = await db.from('practice_profiles').update({
      status: 'approved',
      approved_name: name,
      display_name: name,
      pending_name: null,
      updated_at: new Date().toISOString(),
    }).eq('id', profileId)
    if (error) return { error: 'The application could not be approved.' }
  } else {
    const { error } = await db.from('practice_profiles').update({
      status: decision,
      pending_name: null,
      updated_at: new Date().toISOString(),
    }).eq('id', profileId)
    if (error) return { error: 'The application could not be updated.' }
    if (decision === 'suspended') {
      await db.from('practice_guides').update({ published_at: null }).eq('user_id', (await db.from('practice_profiles').select('user_id').eq('id', profileId).maybeSingle()).data?.user_id ?? '')
    }
  }
  revalidatePath('/admin/practice')
  return {}
}

export async function takeDownGuideAction(guideId: string): Promise<{ error?: string }> {
  if (!uuidSchema.safeParse(guideId).success) return { error: 'That guide is no longer here.' }
  const db = await adminDb()
  if (!db) return { error: 'Practice review is unavailable.' }
  const { error } = await db.from('practice_guides').update({
    taken_down_at: new Date().toISOString(),
    published_at: null,
  }).eq('id', guideId)
  if (error) return { error: 'The guide could not be taken down.' }
  revalidatePath('/admin/practice')
  return {}
}

export async function resolveOptOutAction(optOutId: string): Promise<{ error?: string }> {
  if (!uuidSchema.safeParse(optOutId).success) return { error: 'That request is no longer here.' }
  const db = await adminDb()
  if (!db) return { error: 'Practice review is unavailable.' }
  const { error } = await db.from('practice_opt_outs').update({ status: 'reviewed' }).eq('id', optOutId)
  if (error) return { error: 'The request could not be marked resolved.' }
  revalidatePath('/admin/practice')
  return {}
}
