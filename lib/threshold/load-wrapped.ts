import 'server-only'

import { ifShared, loadConsent } from '@/lib/context/load-consent'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { preferences, reports } from '@/lib/reflections/repository'
import { hasReflectionAccess } from '@/lib/reflections/service'
import { addDays, localDate, unwrappedOpensOn } from '@/lib/reflections/periods'
import { buildStoryFrames, type StoryFrame } from '@/lib/reflections/story'
import { buildWrapped, type UnwrappedAnswers, type WrappedData } from '@/lib/reflections/wrapped'
import { loadYearTimeline } from '@/lib/reviews/load-year-timeline'
import type { CheckInRow } from '@/lib/insights/check-in-rhythms'
import { getPlannerYearWithOverride } from '@/lib/commerce/planner-year'
import { loadThresholdRow } from '@/lib/threshold/load'
import { loadUnwrappedAnswers } from '@/lib/threshold/unwrapped-answers'
import { todayInNewYork } from '@/lib/threshold/state'
import type { NatalChart } from '@/types/blueprint'

/**
 * Where the written part of Yearly Unwrapped stands:
 * - ready: the year report is prepared and its frames are in the story.
 * - preparing: it is being prepared now (the morning job, or another tab).
 * - can-prepare: it has opened and this member can prepare it here.
 * - unavailable: it can't be prepared here (not open yet, no reflection
 *   access, no timezone saved, or a year with nothing recorded); the frames
 *   built from the record still play.
 */
export type WrappedReportState = 'ready' | 'preparing' | 'can-prepare' | 'unavailable'

export interface ThresholdWrapped {
  wrapped: WrappedData
  report: WrappedReportState
  /** What the member has already told their year, so the taps come back as they left them. */
  answers: UnwrappedAnswers | null
}

interface ProfileBits {
  id: string
  display_name: string | null
  natal_chart: unknown
}

export async function loadThresholdWrapped(profile: ProfileBits, priorYear: number, priorWord: string | null, todayET: string): Promise<ThresholdWrapped> {
  const admin = createAdminSupabase()
  const opensOn = unwrappedOpensOn(priorYear)
  const from = `${priorYear}-01-01`
  const through = [addDays(todayET, -1), addDays(opensOn, -1)].sort()[0]

  let storyFrames: StoryFrame[] = []
  let report: WrappedReportState = 'unavailable'
  let reportCounts: { observedDays: number; months: Array<{ month: string; days: number }> } | null = null
  let themes: WrappedData['themes'] = []
  try {
    const yearReport = (await reports(profile.id)).find(r => r.kind === 'year' && r.period_start === from)
    if (yearReport?.status === 'ready' && yearReport.content) {
      storyFrames = buildStoryFrames(yearReport.content, yearReport.analysis, yearReport.sources)
      report = 'ready'
    } else if (yearReport?.status === 'generating') {
      report = 'preparing'
    } else if (todayET >= opensOn && yearReport?.status !== 'empty') {
      const [settings, access] = await Promise.all([preferences(profile.id), hasReflectionAccess(profile.id)])
      if (settings.timezone && access) report = 'can-prepare'
    }
    if (yearReport?.analysis && (yearReport.status === 'ready' || yearReport.status === 'empty')) {
      reportCounts = { observedDays: yearReport.analysis.observedDays, months: yearReport.analysis.months }
      themes = (yearReport.analysis.patterns ?? []).map(p => ({ key: p.key, label: p.label, distinctDays: p.distinctDays, recurring: p.recurring }))
    }
  } catch (err) {
    console.error('[threshold] year report lookup failed', err instanceof Error ? err.message : err)
  }

  const consent = await loadConsent(profile.id)
  // Dates and counts only: no entry text crosses into these frames.
  const [entries, logs, timeline, joined, answers] = await Promise.all([
    admin.from('journal_entries').select('entry_date').eq('user_id', profile.id).gte('entry_date', from).lte('entry_date', through),
    ifShared(consent.checkIns, () => admin.from('daily_logs').select('log_date, energy_level, mood_tag, lunar_phase').eq('user_id', profile.id).gte('log_date', from).lte('log_date', through)),
    loadYearTimeline(profile.id, priorYear, todayET, [priorYear]).catch(err => {
      console.error('[threshold] year timeline unavailable', err instanceof Error ? err.message : err)
      return null
    }),
    admin.from('user_profiles').select('created_at').eq('id', profile.id).maybeSingle(),
    loadUnwrappedAnswers(admin, profile.id, priorYear),
  ])
  const checkIns = (logs.data ?? []) as CheckInRow[]
  const recordedDates = [
    ...(entries.data ?? []).map(e => String(e.entry_date)),
    ...checkIns.filter(r => r.energy_level !== null || r.mood_tag).map(r => r.log_date),
  ]

  const monthLines: Record<string, string | null> = {}
  for (const m of timeline?.months ?? []) monthLines[m.start.slice(0, 7)] = m.state === 'read' ? m.line : null

  const chart = profile.natal_chart as NatalChart | null
  const wrapped = buildWrapped({
    year: priorYear,
    displayName: profile.display_name,
    word: priorWord,
    bigThree: chart?.sun?.sign && chart.moon?.sign ? { sun: chart.sun.sign, moon: chart.moon.sign, rising: chart.birthTimeUnknown ? null : chart.rising ?? null } : null,
    through,
    recordedDates,
    checkIns,
    monthLines,
    sky: (timeline?.sky ?? []).map(s => ({ id: s.id, title: s.title, subtitle: s.subtitle, start: s.start, end: s.end, personal: s.personal, theme: s.theme, meaning: s.meaning })),
    themes,
    storyFrames,
    report: reportCounts,
    joinedOn: typeof joined.data?.created_at === 'string' ? joined.data.created_at.slice(0, 10) : null,
  })
  return { wrapped, report, answers }
}

/**
 * Yearly Unwrapped for any year, as Insights shows it. The year's word is
 * the one set for it: kept on the threshold row when the member crossed out
 * of it, and still on the profile while that year is the one closing.
 */
export async function loadYearWrapped(profileId: string, year: number, now = new Date()): Promise<ThresholdWrapped | null> {
  const admin = createAdminSupabase()
  const { data: profile, error } = await admin
    .from('user_profiles')
    .select('id, display_name, natal_chart, word_of_year')
    .eq('id', profileId)
    .maybeSingle()
  if (error || !profile) return null
  const [threshold, settings] = await Promise.all([
    loadThresholdRow(admin, profileId, year + 1),
    preferences(profileId).catch(() => null),
  ])
  const word = threshold.row
    ? threshold.row.prior_word
    : year + 1 >= getPlannerYearWithOverride(now) ? (profile.word_of_year as string | null) : null
  const today = settings?.timezone ? localDate(now, settings.timezone) : todayInNewYork(now)
  return loadThresholdWrapped(profile as ProfileBits, year, word, today)
}
