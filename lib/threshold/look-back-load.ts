import 'server-only'

import { createAdminSupabase } from '@/lib/supabase/admin'
import { generateThresholdLookBack } from '@/lib/ai/threshold-look-back-generator'
import type { ThresholdLookBackSources } from '@/lib/ai/threshold-look-back-system-prompt'
import { areaLabel } from '@/lib/look-ahead/goals'
import { loadEvidence } from '@/lib/reflections/load-evidence'
import { validTimezone, type ReflectionPeriod } from '@/lib/reflections/periods'
import { preferences } from '@/lib/reflections/repository'
import { loadYearTimeline } from '@/lib/reviews/load-year-timeline'
import type { NatalChart } from '@/types/blueprint'
import {
  EMPTY_ANSWERS,
  INTENTION_KEYS,
  isIntentionChoice,
  readingSource,
  relevantRecords,
  type IntentionAnswers,
  type IntentionChoice,
  type IntentionKey,
  type Intentions,
  type LookBackItemKey,
  type LookBackReading,
} from './look-back'
import { loadThresholdRow, type YearThresholdRow } from './load'
import { todayInNewYork } from './state'

type Admin = ReturnType<typeof createAdminSupabase>

interface ItemRow {
  item_key: string
  item_text: string | null
  choice: string | null
  new_text: string | null
  reading: unknown
  reading_source: string | null
}

/** Last year's intentions: kept on the threshold row once crossed, still on the profile until then. */
export function priorIntentionsFor(
  row: YearThresholdRow | null,
  profile: { word_of_year: string | null; year_vision: string | null; what_to_release: string | null },
): Intentions {
  return row
    ? { word: row.prior_word, vision: row.prior_vision, release: row.prior_release }
    : { word: profile.word_of_year, vision: profile.year_vision, release: profile.what_to_release }
}

function isReading(value: unknown): value is LookBackReading {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  return typeof v.summary === 'string' && typeof v.question === 'string' && Array.isArray(v.moments)
}

export interface LookBackState {
  /** False when the answers can't be saved here (the table isn't there yet, or the read failed). */
  available: boolean
  answers: IntentionAnswers
  /** Readings already written, keyed by item, for the text each item has now. */
  readings: Partial<Record<LookBackItemKey, LookBackReading>>
}

/**
 * What the member has already answered and read in this year's look back.
 * `texts` is each item's current text: a reading written from other words is
 * left out, so it is read again.
 */
export async function loadLookBackState(admin: Admin, profileId: string, planYear: number, texts: Partial<Record<LookBackItemKey, string>>): Promise<LookBackState> {
  const { data, error } = await admin
    .from('year_threshold_items')
    .select('item_key, item_text, choice, new_text, reading, reading_source')
    .eq('user_id', profileId)
    .eq('plan_year', planYear)
  if (error) {
    console.error('[threshold/look-back] items lookup failed', { profileId, code: error.code })
    return { available: false, answers: EMPTY_ANSWERS, readings: {} }
  }
  const answers: IntentionAnswers = { ...EMPTY_ANSWERS }
  const readings: LookBackState['readings'] = {}
  for (const row of (data ?? []) as ItemRow[]) {
    const key = row.item_key as LookBackItemKey
    if ((INTENTION_KEYS as readonly string[]).includes(key)) {
      const k = key as IntentionKey
      answers[k] = { choice: isIntentionChoice(k, row.choice) ? row.choice : null, newText: row.new_text }
    }
    const text = texts[key]
    if (text && row.reading_source === readingSource(text) && isReading(row.reading)) readings[key] = row.reading
  }
  return { available: true, answers, readings }
}

export async function saveIntentionAnswer(
  admin: Admin,
  profileId: string,
  planYear: number,
  key: IntentionKey,
  itemText: string | null,
  choice: IntentionChoice | null,
  newText: string | null,
): Promise<boolean> {
  const { error } = await admin
    .from('year_threshold_items')
    .upsert(
      { user_id: profileId, plan_year: planYear, item_key: key, item_text: itemText, choice, new_text: newText },
      { onConflict: 'user_id,plan_year,item_key' },
    )
  if (error) console.error('[threshold/look-back] save failed', { profileId, key, code: error.code })
  return !error
}

interface ProfileForReading {
  id: string
  natal_chart: unknown
  planner_tz: string | null
  word_of_year: string | null
  year_vision: string | null
  what_to_release: string | null
}

export type ReadingResult =
  | { ok: true; reading: LookBackReading }
  | { ok: false; status: number; error: string }

/**
 * The written look back for one item: from the saved copy when it was written
 * from the same words, otherwise written now and saved.
 */
export async function readingForItem(profile: ProfileForReading, planYear: number, key: LookBackItemKey): Promise<ReadingResult> {
  const admin = createAdminSupabase()
  const priorYear = planYear - 1

  // ── What the item is, in the member's own words ──────────────────────
  let label: string
  let text: string | null
  let kind: ThresholdLookBackSources['kind']
  let goalId: string | null = null
  if (key === 'word' || key === 'vision' || key === 'release') {
    const threshold = await loadThresholdRow(admin, profile.id, planYear)
    const prior = priorIntentionsFor(threshold.row, profile)
    kind = key
    text = prior[key]
    label = key === 'word' ? `Your word for ${priorYear}` : key === 'vision' ? `Your vision for ${priorYear}` : `What you were releasing in ${priorYear}`
  } else {
    goalId = key.slice(5)
    const { data: goal, error } = await admin
      .from('area_goals')
      .select('id, title, goal_categories(name)')
      .eq('id', goalId)
      .eq('user_id', profile.id)
      .maybeSingle()
    if (error) return { ok: false, status: 503, error: 'Your goals could not be reached just now. Please try again.' }
    if (!goal) return { ok: false, status: 404, error: 'That goal was not found.' }
    const category = Array.isArray(goal.goal_categories) ? goal.goal_categories[0] : goal.goal_categories
    const areaName = (category as { name?: string } | null)?.name ?? null
    kind = 'goal'
    text = goal.title as string
    label = areaName ? `A goal in ${areaLabel(areaName)}` : 'A goal'
  }
  text = text?.trim() || null
  if (!text) return { ok: false, status: 404, error: `There is nothing written for this in ${priorYear}.` }
  const source = readingSource(text)

  // ── Already written from these words? ────────────────────────────────
  const { data: saved, error: savedError } = await admin
    .from('year_threshold_items')
    .select('reading, reading_source')
    .eq('user_id', profile.id)
    .eq('plan_year', planYear)
    .eq('item_key', key)
    .maybeSingle()
  // Unreachable (or not there yet): write it fresh rather than fail.
  if (savedError) console.error('[threshold/look-back] saved reading lookup failed', { code: savedError.code })
  if (!savedError && saved && saved.reading_source === source && isReading(saved.reading)) return { ok: true, reading: saved.reading }

  // ── Their year: records (shared with Insights only) and the sky ─────
  let timezone = 'America/New_York'
  try {
    const prefs = await preferences(profile.id)
    const tz = prefs.timezone ?? profile.planner_tz
    if (tz && validTimezone(tz)) timezone = tz
  } catch {
    if (profile.planner_tz && validTimezone(profile.planner_tz)) timezone = profile.planner_tz
  }
  const period: ReflectionPeriod = { kind: 'year', start: `${priorYear}-01-01`, end: `${planYear}-01-01`, timezone }

  const [evidence, timeline] = await Promise.all([
    loadEvidence(profile.id, period).catch((err) => {
      // Too much, or unreachable: read it through the sky rather than fail.
      console.error('[threshold/look-back] evidence unavailable', err instanceof Error ? err.message : err)
      return null
    }),
    loadYearTimeline(profile.id, priorYear, todayInNewYork(), [priorYear]).catch(() => null),
  ])
  const records = relevantRecords(text, evidence ?? [], { goalId })
  const recordedDays = new Set((evidence ?? []).filter((e) => e.lived !== false).map((e) => e.date)).size
  const sky = (timeline?.sky ?? [])
    .filter((s) => s.personal)
    .sort((a, b) => (Date.parse(b.end) - Date.parse(b.start)) - (Date.parse(a.end) - Date.parse(a.start)))
    .slice(0, 10)
    .map((s) => ({ title: s.title, subtitle: s.subtitle, start: s.start, end: s.end, theme: s.theme }))
  const chart = profile.natal_chart as NatalChart | null

  let reading: LookBackReading
  try {
    reading = await generateThresholdLookBack(profile.id, {
      priorYear,
      planYear,
      label,
      kind,
      text,
      records: records.map((r) => ({ date: r.date, kind: r.kind, title: r.title, text: r.text.slice(0, 500) })),
      recordedDays,
      sky,
      bigThree: chart?.sun?.sign && chart.moon?.sign ? { sun: chart.sun.sign, moon: chart.moon.sign, rising: chart.birthTimeUnknown ? null : chart.rising ?? null } : null,
    })
  } catch (err) {
    console.error('[threshold/look-back] reading failed', err instanceof Error ? err.message : err)
    return { ok: false, status: 502, error: 'This look back couldn’t be written just now. Please try again in a moment.' }
  }

  // Saving is a courtesy: a failed save still shows the reading.
  const { error: saveError } = await admin
    .from('year_threshold_items')
    .upsert(
      {
        user_id: profile.id,
        plan_year: planYear,
        item_key: key,
        item_text: text,
        reading,
        reading_source: source,
        reading_generated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,plan_year,item_key', ignoreDuplicates: false },
    )
  if (saveError) console.error('[threshold/look-back] reading save failed', { code: saveError.code })
  return { ok: true, reading }
}
