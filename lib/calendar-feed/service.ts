import 'server-only'

import { createServerSupabase } from '@/lib/supabase/server'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import {
  DEFAULT_LAYERS,
  SETTINGS_COLUMNS,
  type CalendarFeedSettings,
  type LayerKey,
} from './model'
import { hashFeedToken, newFeedToken } from './token'

type Result<T> = { success: true; data: T } | { success: false; error: string }

const fail = (what: string, code?: string): { success: false; error: string } => {
  console.error(`[calendar-feed] ${what}`, code)
  return { success: false, error: 'Something went wrong. Please try again.' }
}

export async function feedContext() {
  const db = await createServerSupabase()
  const { data: profile } = await db
    .from('user_profiles')
    .select('id, birth_lat, birth_lng, birth_tz, planner_lat, planner_lng, planner_tz')
    .maybeSingle()
  if (!profile) return null
  const { timeZone } = resolvePlannerLocation(profile)
  return { db, userId: profile.id as string, timeZone }
}

type Context = NonNullable<Awaited<ReturnType<typeof feedContext>>>

export async function loadFeedSettings(c: Context): Promise<Result<CalendarFeedSettings | null>> {
  const { data, error } = await c.db.from('calendar_feeds').select(SETTINGS_COLUMNS).eq('user_id', c.userId).maybeSingle()
  if (error) return fail('load', error.code)
  return { success: true, data: (data as CalendarFeedSettings | null) ?? null }
}

export async function createFeed(c: Context): Promise<Result<{ token: string; settings: CalendarFeedSettings }>> {
  const existing = await loadFeedSettings(c)
  if (!existing.success) return existing
  if (existing.data?.enabled) {
    return { success: false, error: 'A calendar link is already on. Replace it to get a new URL.' }
  }

  const token = newFeedToken()
  const token_hash = hashFeedToken(token)
  const now = new Date().toISOString()

  if (existing.data) {
    const { data, error } = await c.db
      .from('calendar_feeds')
      .update({ token_hash, enabled: true, updated_at: now, rotated_at: now })
      .eq('user_id', c.userId)
      .select(SETTINGS_COLUMNS)
      .maybeSingle()
    if (error || !data) return fail('reenable', error?.code)
    return { success: true, data: { token, settings: data as CalendarFeedSettings } }
  }

  const { data, error } = await c.db
    .from('calendar_feeds')
    .insert({ user_id: c.userId, token_hash, enabled: true, ...DEFAULT_LAYERS })
    .select(SETTINGS_COLUMNS)
    .maybeSingle()
  if (error || !data) return fail('create', error?.code)
  return { success: true, data: { token, settings: data as CalendarFeedSettings } }
}

export async function replaceFeed(c: Context): Promise<Result<{ token: string; settings: CalendarFeedSettings }>> {
  const token = newFeedToken()
  const now = new Date().toISOString()
  const { data, error } = await c.db
    .from('calendar_feeds')
    .update({ token_hash: hashFeedToken(token), enabled: true, updated_at: now, rotated_at: now })
    .eq('user_id', c.userId)
    .select(SETTINGS_COLUMNS)
    .maybeSingle()
  if (error) return fail('replace', error.code)
  if (!data) return { success: false, error: 'There is no calendar link to replace yet.' }
  return { success: true, data: { token, settings: data as CalendarFeedSettings } }
}

export async function disableFeed(c: Context): Promise<Result<CalendarFeedSettings>> {
  const now = new Date().toISOString()
  const { data, error } = await c.db
    .from('calendar_feeds')
    .update({ enabled: false, updated_at: now })
    .eq('user_id', c.userId)
    .select(SETTINGS_COLUMNS)
    .maybeSingle()
  if (error) return fail('disable', error.code)
  if (!data) return { success: false, error: 'There is no calendar link to turn off.' }
  return { success: true, data: data as CalendarFeedSettings }
}

export async function updateFeedLayers(
  c: Context,
  layers: Record<LayerKey, boolean>,
): Promise<Result<CalendarFeedSettings>> {
  const now = new Date().toISOString()
  const { data, error } = await c.db
    .from('calendar_feeds')
    .update({ ...layers, updated_at: now })
    .eq('user_id', c.userId)
    .select(SETTINGS_COLUMNS)
    .maybeSingle()
  if (error) return fail('layers', error.code)
  if (!data) return { success: false, error: 'Create a calendar link before choosing layers.' }
  return { success: true, data: data as CalendarFeedSettings }
}
