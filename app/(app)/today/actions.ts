'use server'

import { revalidatePath } from 'next/cache'
import { auth } from '@clerk/nextjs/server'
import { createJournalEntry } from '@/lib/journal/entry-service'
import type { JoinedPattern } from '@/lib/journal/pattern-discoveries'
import { requireActivePlannerAccess, requireOracleAccess } from '@/lib/commerce/access'
import { localDateInTimeZone } from '@/lib/journal/entry-sky'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { createServerSupabase } from '@/lib/supabase/server'
import { saveCheckIn } from '@/lib/today/check-in'
import { parseCheckIn, type CheckIn } from '@/lib/today/check-in-options'

const MIN_BODY_LEN = 1
const MAX_BODY_LEN = 4000
const MAX_TAGS = 6
const MAX_TAG_LEN = 32

export type SaveLineResult =
  | { ok: true; entryId: string; joinedPatterns: JoinedPattern[] }
  | { ok: false; error: string }

/** Server action for Today's quick-line composer. */
export async function saveLineForToday(
  rawBody: string,
  tags: string[],
  starterAction?: string,
  includeInInsights?: boolean,
): Promise<SaveLineResult> {
  const body = rawBody.trim()
  if (body.length < MIN_BODY_LEN) return { ok: false, error: 'Write at least a sentence.' }
  if (body.length > MAX_BODY_LEN) {
    return { ok: false, error: 'That line is longer than the daily composer supports.' }
  }

  const normalizedTags = Array.from(
    new Set(
      tags
        .map((tag) => tag.trim().toLowerCase())
        .filter((tag) => tag.length > 0 && tag.length <= MAX_TAG_LEN),
    ),
  ).slice(0, MAX_TAGS)

  // Date the line in the member's own timezone (same resolution as Insights),
  // falling back to New York if the profile can't be read.
  const supabase = await createServerSupabase()
  const { data: locationProfile } = await supabase
    .from('user_profiles')
    .select('birth_lat, birth_lng, birth_tz, planner_lat, planner_lng, planner_tz')
    .maybeSingle()
  const entryDate = localDateInTimeZone(new Date(), resolvePlannerLocation(locationProfile).timeZone)

  const result = await createJournalEntry({
    consent: typeof includeInInsights === 'boolean' ? {include_in_insights: includeInInsights, include_in_stelloquy:false} : undefined,
    title: typeof starterAction === 'string' ? starterAction.trim().slice(0, 160) : null,
    body,
    entryDate,
    isRitual: false,
    transitContext:
      normalizedTags.length > 0 ? { context: `tags: ${normalizedTags.join(', ')}` } : null,
    // No explicit consent: the entry starts with the user's journal defaults
    // (included unless they chose "choose each").
    source: 'today_quick_entry',
  })

  if (!result.success) {
    const error =
      result.code === 'entry_write_failed'
        ? 'Could not save that line.'
        : 'Could not load your profile.'
    return { ok: false, error }
  }

  revalidatePath('/today')
  revalidatePath('/insights')
  return { ok: true, entryId: result.data.id, joinedPatterns: result.joinedPatterns }
}

export type SaveCheckInResult = { ok: true; checkIn: CheckIn } | { ok: false; error: string }

/** Only requested for members using the guided experience. All queries use member RLS. */
export async function firstVisitMilestones() {
  const { userId } = await auth()
  if (!userId) return null
  const db = await createServerSupabase()
  const [entries, included, denied] = await Promise.all([
    db.from('journal_entries').select('id').limit(1),
    db.from('journal_entries').select('id').eq('include_in_insights', true).limit(3),
    requireOracleAccess(userId),
  ])
  const basic = { hasEntry: !!entries.data?.length, included: included.data?.length ?? 0 }
  if (denied) return { ...basic, oracle: false, map: false, following: false }
  const [captures, channels] = await Promise.all([
    db.from('oracle_captures').select('id,capture_topics!inner(kind)').eq('include_in_insights', true).limit(2),
    db.from('forecast_channels').select('id').limit(1),
  ])
  return { ...basic, oracle: true, map: captures.data?.length === 2, following: !!channels.data?.length }
}

/** Server action for Today's check-in: an energy level and a mood word, either of which may be cleared. */
export async function saveTodayCheckIn(input: { energy: number | null; mood: string | null }): Promise<SaveCheckInResult> {
  const { userId } = await auth()
  if (!userId) return { ok: false, error: 'Please sign in again.' }
  const checkIn = parseCheckIn(input)
  if (!checkIn) return { ok: false, error: 'That check-in could not be read.' }
  if (await requireActivePlannerAccess(userId)) return { ok: false, error: 'Check-ins need an active planner.' }

  const result = await saveCheckIn(checkIn)
  if (!result.success) return { ok: false, error: result.error }
  revalidatePath('/today')
  revalidatePath('/insights')
  return { ok: true, checkIn: result.data }
}
