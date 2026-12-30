'use server'
import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { createServerSupabase } from '@/lib/supabase/server'
import { clearSharedLookBacks } from '@/lib/context/load'

export async function setForecastSharing(include: boolean): Promise<{ error?: string }> {
  const { userId } = await auth()
  if (!userId || typeof include !== 'boolean') return { error: 'Please sign in again.' }
  const db = await createServerSupabase()
  const { data: profile } = await db.from('user_profiles').select('id').eq('clerk_user_id', userId).maybeSingle()
  if (!profile) return { error: 'Could not open your profile.' }
  try {
    if (!include) await clearSharedLookBacks(profile.id)
  } catch (e) {
    console.error('[context]', e instanceof Error ? e.message : '')
    return { error: 'Could not change this. Please try again.' }
  }
  const { error } = await db.from('context_preferences').upsert({ user_id: profile.id, include_forecasts: include, updated_at: new Date().toISOString() })
  if (error) {
    console.error('[context] saving preference failed', error.code)
    return { error: 'Could not change this. Please try again.' }
  }
  revalidatePath('/forecasts')
  return {}
}
