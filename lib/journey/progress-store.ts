import 'server-only'

import { createServerSupabase } from '@/lib/supabase/server'
import { isJourneyData, type JourneyData, type JourneyRecord, type JourneySnapshot } from './progress'

type Result<T> = { success: true; data: T } | { success: false; error: string }

const UNAVAILABLE = 'Your progress is kept on this device for now.'

function log(where: string, error: { code?: string }) {
  // PGRST205 / 42P01: migration 0084 isn't applied yet, which is expected.
  if (error.code !== 'PGRST205' && error.code !== '42P01') console.error(`[journey] ${where} failed`, error.code)
}

/** Reads through the member's own RLS client. Any failure means "use the browser copy". */
export async function loadJourney(profileId: string, journey: string): Promise<JourneySnapshot> {
  try {
    const db = await createServerSupabase()
    const { data, error } = await db
      .from('journey_progress')
      .select('data, updated_at')
      .eq('user_id', profileId)
      .eq('journey', journey)
      .maybeSingle()
    if (error) {
      log('load', error)
      return { stored: false, record: null }
    }
    return {
      stored: true,
      record: data && isJourneyData(data.data) ? { data: data.data, savedAt: String(data.updated_at) } : null,
    }
  } catch {
    return { stored: false, record: null }
  }
}

export async function saveJourney(profileId: string, journey: string, data: JourneyData): Promise<Result<JourneyRecord>> {
  const savedAt = new Date().toISOString()
  const db = await createServerSupabase()
  const { error } = await db
    .from('journey_progress')
    .upsert({ user_id: profileId, journey, data, updated_at: savedAt }, { onConflict: 'user_id,journey' })
  if (error) {
    log('save', error)
    return { success: false, error: UNAVAILABLE }
  }
  return { success: true, data: { data, savedAt } }
}

export async function clearJourney(profileId: string, journey: string): Promise<Result<null>> {
  const db = await createServerSupabase()
  const { error } = await db.from('journey_progress').delete().eq('user_id', profileId).eq('journey', journey)
  if (error) {
    log('clear', error)
    return { success: false, error: UNAVAILABLE }
  }
  return { success: true, data: null }
}
