import 'server-only'

import { createServerSupabase } from '@/lib/supabase/server'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { resolveTodayDateISO } from '@/lib/today/mock-today-date'
import { loadStudies } from '@/lib/studies/load-studies'
import type { Observation } from '@/lib/studies/model'
import type { NatalChart } from '@/types/blueprint'
import { getTimingIntention } from './intentions'
import { looksCoercive } from './medical'
import { PAGE } from './copy'
import { resolveSearch } from './search'
import {
  addDays,
  publicWindow,
  type FindResult,
  type Outcome,
  type SavedChoice,
  type SuggestedWindow,
} from './model'
import { nudgesFromOutcomes, nudgesFromStudies, type StudyBundle } from './personal-tuning'
import { scoreWindows, type PersonalNudge } from './score-windows'

/**
 * findWindows and dateFinderContext do not read KIAROS_DATE_FINDER.
 * The find-a-time page and actions check that flag. Other callers, including
 * Stelloquy, can use these functions, or scoreWindows in score-windows.ts,
 * without turning the page on.
 */

type Result<T> = { success: true; data: T } | { success: false; error: string }

const fail = (what: string, code?: string): { success: false; error: string } => {
  console.error(`[date-finder] ${what}`, code)
  return { success: false, error: 'Something went wrong. Please try again.' }
}

const CHOICE_COLUMNS =
  'id, intention_id, title, item_date, start_minute, duration_minutes, window_start, window_end, hour_ruler, slot, tier, reasons, plan_item_id, outcome, outcome_note, created_at'

export async function dateFinderContext() {
  const db = await createServerSupabase()
  const { data: profile } = await db
    .from('user_profiles')
    .select('id, birth_lat, birth_lng, birth_tz, planner_lat, planner_lng, planner_tz, natal_chart')
    .maybeSingle()
  if (!profile) return null
  const location = resolvePlannerLocation(profile)
  const now = new Date()
  return {
    db,
    userId: profile.id as string,
    natalChart: (profile.natal_chart as NatalChart | null) ?? null,
    ...location,
    now,
    today: resolveTodayDateISO({ timeZone: location.timeZone, now }),
  }
}

type Context = NonNullable<Awaited<ReturnType<typeof dateFinderContext>>>

function missingTable(code?: string): boolean {
  return code === 'PGRST205' || code === '42P01' || code === 'PGRST204'
}

export async function loadSettings(c: Context): Promise<{ personalTuning: boolean; available: boolean }> {
  const { data, error } = await c.db.from('date_finder_settings').select('personal_tuning').eq('user_id', c.userId).maybeSingle()
  if (error) {
    if (!missingTable(error.code)) console.error('[date-finder] settings', error.code)
    return { personalTuning: false, available: !missingTable(error.code) }
  }
  return { personalTuning: !!data?.personal_tuning, available: true }
}

export async function saveSettings(c: Context, personalTuning: boolean): Promise<Result<null>> {
  const { error } = await c.db.from('date_finder_settings').upsert(
    { user_id: c.userId, personal_tuning: personalTuning, updated_at: new Date().toISOString() },
    { onConflict: 'user_id' },
  )
  if (error) return missingTable(error.code) ? { success: false, error: PAGE.missingTable } : fail('settings', error.code)
  return { success: true, data: null }
}

export async function loadChoices(c: Context): Promise<Result<SavedChoice[]>> {
  const { data, error } = await c.db
    .from('date_finder_choices')
    .select(CHOICE_COLUMNS)
    .order('item_date', { ascending: false })
    .order('start_minute', { ascending: true })
    .limit(80)
  if (error) {
    if (missingTable(error.code)) return { success: true, data: [] }
    return fail('load', error.code)
  }
  return { success: true, data: (data ?? []) as SavedChoice[] }
}

async function loadTuning(c: Context, intentionId: string, choices: SavedChoice[]): Promise<PersonalNudge[]> {
  const loaded = await loadStudies(c.db, { userId: c.userId, limit: 40 })
  const bundles: StudyBundle[] = []
  if (!loaded.error) {
    for (const study of loaded.studies) {
      const { data, error } = await c.db
        .from('study_observations')
        .select('day, outcome, note, matched, value')
        .eq('study_id', study.id)
        .order('day')
        .limit(400)
      if (error) continue
      bundles.push({ study, observations: (data ?? []) as Observation[] })
    }
  }
  return [...nudgesFromStudies(bundles, c.today), ...nudgesFromOutcomes(choices, intentionId)]
}

export async function findWindows(
  c: Context,
  input: { intention?: string; title?: string; from: string; to: string; personalTuning?: boolean },
): Promise<Result<FindResult>> {
  const resolved = resolveSearch({ ...input, today: c.today })
  if (!resolved.success) {
    if (resolved.error === PAGE.medicalBody) {
      return {
        success: true,
        data: {
          intentionId: 'health',
          intentionLabel: getTimingIntention('health').label,
          classifiedFromTitle: false,
          windows: [],
          notes: [PAGE.medicalTitle, PAGE.medicalBody],
          tuningNotes: [],
          medicalBlocked: true,
        },
      }
    }
    return resolved
  }

  const { intentionId, title, classifiedFromTitle, from, to } = resolved.data
  const intention = getTimingIntention(intentionId)
  const notes: string[] = [PAGE.frame]
  if (!c.natalChart) notes.push(PAGE.noChart)
  if (intentionId === 'health') notes.push(PAGE.healthCaveat)
  const coercive = intention.ethicsGuard === 'no-coercion' && looksCoercive(title)
  if (coercive) notes.push(PAGE.coercion)
  if (intention.conflictNote) notes.push(intention.conflictNote)

  let tuning: PersonalNudge[] | undefined
  let tuningNotes: string[] = []
  if (input.personalTuning) {
    const choices = await loadChoices(c)
    tuning = await loadTuning(c, intentionId, choices.success ? choices.data : [])
    if (!tuning.some((n) => n.delta !== 0)) tuningNotes = [PAGE.tuningIdle]
  }

  const scored = scoreWindows(
    {
      intentionId,
      from,
      to,
      now: c.now,
      lat: c.lat,
      lng: c.lng,
      timeZone: c.timeZone,
      natalChart: c.natalChart,
      tuning,
    },
    coercive,
  )
  if (scored.equalHours) notes.push(PAGE.equalHours)
  if (input.personalTuning && scored.tuningNotes.length) tuningNotes = scored.tuningNotes
  if (!scored.windows.length) notes.push(PAGE.noWindows)

  return {
    success: true,
    data: {
      intentionId,
      intentionLabel: intention.label,
      classifiedFromTitle,
      windows: scored.windows.map(publicWindow),
      notes,
      tuningNotes,
      medicalBlocked: false,
    },
  }
}

export async function saveChoice(
  c: Context,
  input: {
    intention?: string
    title?: string
    from: string
    to: string
    windowId: string
    addToPlanner: boolean
    personalTuning?: boolean
  },
): Promise<Result<{ choice: SavedChoice; window: SuggestedWindow }>> {
  const found = await findWindows(c, input)
  if (!found.success) return found
  if (found.data.medicalBlocked) return { success: false, error: PAGE.medicalBody }
  const window = found.data.windows.find((w) => w.id === input.windowId)
  if (!window) return { success: false, error: 'That window is no longer in this search. Look again.' }

  let planItemId: string | null = null
  if (input.addToPlanner) {
    const title = (input.title ?? '').trim() || `Time to ${found.data.intentionLabel}`
    const { data: maxRow } = await c.db
      .from('plan_items')
      .select('sort_order')
      .eq('item_date', window.date)
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle()
    const nextSort = (maxRow?.sort_order ?? -1) + 1
    const inserted = await c.db
      .from('plan_items')
      .insert({
        user_id: c.userId,
        item_date: window.date,
        title: title.slice(0, 200),
        sort_order: nextSort,
        start_minute: window.startMinute,
        duration_minutes: window.durationMinutes,
        source: 'manual',
      })
      .select('id')
      .single()
    if (inserted.error) return fail('plan-item', inserted.error.code)
    planItemId = inserted.data.id as string
  }

  const hour = window.hourLabel.replace(/ hour$/, '')
  const { data, error } = await c.db
    .from('date_finder_choices')
    .insert({
      user_id: c.userId,
      intention_id: found.data.intentionId,
      title: (input.title ?? '').trim() || null,
      item_date: window.date,
      start_minute: window.startMinute,
      duration_minutes: window.durationMinutes,
      window_start: window.startIso,
      window_end: window.endIso,
      hour_ruler: hour,
      slot: window.slot,
      tier: window.tier,
      reasons: { for: window.reasonsFor, against: window.reasonsAgainst },
      plan_item_id: planItemId,
    })
    .select(CHOICE_COLUMNS)
    .single()
  if (error) return missingTable(error.code) ? { success: false, error: PAGE.missingTable } : fail('save', error.code)
  return { success: true, data: { choice: data as SavedChoice, window } }
}

export async function recordOutcome(
  c: Context,
  input: { id: string; outcome: Outcome; note?: string },
): Promise<Result<null>> {
  const { data: row, error } = await c.db
    .from('date_finder_choices')
    .select('id, item_date, outcome')
    .eq('id', input.id)
    .maybeSingle()
  if (error) return fail('find-choice', error.code)
  if (!row) return { success: false, error: 'That choice is no longer here.' }
  if (row.item_date >= c.today) return { success: false, error: 'This window has not passed yet.' }
  const { error: updateError } = await c.db
    .from('date_finder_choices')
    .update({
      outcome: input.outcome,
      outcome_note: input.note?.trim() || null,
      outcome_at: new Date().toISOString(),
    })
    .eq('id', input.id)
  if (updateError) return fail('outcome', updateError.code)
  return { success: true, data: null }
}

export function defaultRange(today: string): { from: string; to: string } {
  return { from: today, to: addDays(today, 13) }
}
