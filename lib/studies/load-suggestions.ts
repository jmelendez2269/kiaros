import { ifShared, loadOwnConsent } from '@/lib/context/load-consent'
import 'server-only'
import { loadSkies } from '@/lib/connections/load'
import { createServerSupabase } from '@/lib/supabase/server'
import { addDays } from '@/lib/reflections/periods'
import { classify } from '@/lib/insights/pattern-explorer'
import { memoryTitles } from '@/lib/insights/memory-titles'
import { profileChart } from '@/lib/forecasts/day-sky'
import type { NatalChart } from '@/types/blueprint'
import { validCondition, type Condition, type Study } from './model'
import { journalSuggestions, type Entry } from './suggestions'
import { conditionFor } from './sky'
import { daysBetween, natalDegrees, pastEvidence, personalStarters, upcoming, type Past, type PastCheckIn, type PastEntry, type Starter } from './insight'
import type { Theme } from '@/lib/insights/pattern-explorer'
import { loadThemes } from '@/lib/insights/load-themes'
import { applyWordings, type Wording } from '@/lib/insights/shared-themes'
import { logStudyError } from './load-studies'

// Call only after the same access check as Patterns. Keep journal text on the server.
export async function loadPastEntries(today: string): Promise<Entry[]> {
  const db = await createServerSupabase()
  const [{ data, error }, saved] = await Promise.all([db.from('journal_entries')
    .select('id,entry_date,lunar_phase,lunar_sign,title,body,mood_tag')
    .eq('include_in_insights', true)
    .gte('entry_date', addDays(today, -364)).lte('entry_date', today)
    .order('entry_date', { ascending: false }).order('id').limit(365), loadThemes(db)])
  if (error) logStudyError('journal lookup', error)
  return (data ?? []).map((e) => ({ ...e, saved: saved.get(e.id)?.title, savedThemes: saved.get(e.id)?.themes }))
}

export function matcher(c: Condition, chart: NatalChart | null, natal?: number | null) {
  if (!validCondition(c.condition_type, c.condition_key)) return null
  const degrees = natal ?? natalDegrees(chart, c)
  if (c.condition_type === 'aspect' && degrees == null) return null
  return conditionFor({ ...c, natal_degrees: degrees })
}

export async function loadSuggestions(today: string, studies: Study[], pattern?: string, known?: { entries: Entry[]; chart: NatalChart | null }) {
  const db = await createServerSupabase()
  let query = db.from('user_pattern_insights').select('id,pattern_type,pattern_key')
  if (pattern) query = query.eq('id', pattern)
  const [patterns, entries, skies, wordings] = await Promise.all([query, known?.entries ?? loadPastEntries(today), loadSkies(),
    db.from('study_wordings').select('condition_type,condition_key,theme,question,entry_ids').limit(200)])
  if (!patterns.data) return []
  return applyWordings(journalSuggestions(entries, patterns.data, skies, today, studies, (c) => {
    const m = matcher(c, known?.chart ?? null)
    if (!m) return 60
    const first = upcoming(m, today, 180, 1)[0]
    return first ? daysBetween(today, first[0]) : null
  }), (wordings.data ?? []) as Wording[], studies.map((s) => s.title))
}

export async function loadChart(clerkId: string) {
  const db = await createServerSupabase()
  const { data } = await db.from('user_profiles')
    .select('id,natal_chart,birth_date,birth_time,birth_time_unknown,house_system,birth_lat,birth_lng,birth_tz')
    .eq('clerk_user_id', clerkId).maybeSingle()
  return data ? profileChart(data) : null
}

export async function loadStarters(chart: NatalChart | null): Promise<Starter[]> {
  const db = await createServerSupabase()
  const { data, error } = await db.from('area_goals').select('title,goal_categories(name)')
    .eq('status', 'active').order('sort_order', { ascending: true }).limit(12)
  if (error) logStudyError('goals lookup', error)
  return personalStarters(chart, (data ?? []).map((g) => {
    const c = Array.isArray(g.goal_categories) ? g.goal_categories[0] : g.goal_categories
    return { title: g.title as string, area: (c as { name?: string } | null)?.name }
  }))
}

type Ask = Condition & { id: string; theme: Theme | null; before: string; natal?: number | null; ahead?: boolean }

/** Past evidence and coming dates for a handful of questions. Optional, so never throws. */
export async function loadContext(today: string, asks: Ask[], entries: Entry[], chart: NatalChart | null, withPast: boolean) {
  const past: Record<string, Past> = {}, next: Record<string, [string, string][]> = {}
  try {
    let checkIns: PastCheckIn[] = [], rows: PastEntry[] = []
    if (withPast && asks.length) {
      const db = await createServerSupabase()
      const consent = await loadOwnConsent(db)
      const { data, error } = await ifShared(consent.checkIns, () => db.from('daily_logs').select('log_date,energy_level,mood_tag')
        .gte('log_date', addDays(today, -364)).lte('log_date', today).limit(400))
      if (error) logStudyError('check-in lookup', error)
      checkIns = (data ?? []).map((d) => ({ day: d.log_date, energy: d.energy_level, mood: d.mood_tag }))
      const titles = memoryTitles(entries)
      rows = entries.map((e) => ({ id: e.id, day: e.entry_date, title: titles.get(e.id) ?? 'Journal entry', themes: e.savedThemes ?? classify([e.title, e.body?.slice(0, 320), e.mood_tag].join(' ')) }))
    }
    for (const a of asks) {
      const m = matcher(a, chart, a.natal)
      if (!m) continue
      if (withPast) {
        const p = pastEvidence(m, a.theme, rows, checkIns, a.before)
        if (p) past[a.id] = p
      }
      if (a.ahead) next[a.id] = upcoming(m, today, a.condition_type.startsWith('lunar') ? 90 : 400)
    }
  } catch (e) {
    logStudyError('context', { message: e instanceof Error ? e.message : 'unknown' })
  }
  return { past, next }
}
