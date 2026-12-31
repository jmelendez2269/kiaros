import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import type { NatalChart } from '@/types/blueprint'
import { cacheGet, cacheSet } from './cache'
import { computeLongCycles, lifeHorizon, progressedAt, releasingAt, type CycleBirth } from './cycles'
import { CONSENT_COLUMNS, consentFrom, type SourceConsent } from './consent'
import { clampDate, maxDate } from './dates'
import { loadPaged } from './page'
import { deriveNotes, type CheckInRow, type PlanRow } from './patterns'
import { skyOnDate } from './sky'
import { coarseTransitWindows, detailTransitWindows } from './transits'
import type {
  ForecastMark,
  JournalMark,
  LayerError,
  MomentMark,
  TimelineDetail,
  TimelineOverview,
  TimelineZoom,
} from './types'
import { resolveDetailRange, transitDetailWindow } from './view'

export type {
  ForecastMark,
  JournalMark,
  LayerError,
  MomentMark,
  TimelineDetail,
  TimelineOverview,
}

export interface TimelineProfile {
  id: string
  display_name: string | null
  natal_chart: NatalChart | null
  birth_date: string | null
  birth_time: string | null
  birth_time_unknown: boolean | null
  birth_tz: string | null
}

function asChart(value: unknown): NatalChart | null {
  if (!value || typeof value !== 'object') return null
  const chart = value as NatalChart
  if (!chart.sun || !chart.moon) return null
  return chart
}

export async function loadTimelineProfile(db: SupabaseClient): Promise<
  | { ok: true; profile: TimelineProfile; chart: NatalChart }
  | { ok: false; error: string; status: number }
> {
  const { data, error } = await db
    .from('user_profiles')
    .select('id, display_name, natal_chart, birth_date, birth_time, birth_time_unknown, birth_tz')
    .maybeSingle()
  if (error) return { ok: false, error: 'Your chart could not be loaded. Refresh the page to try again.', status: 503 }
  if (!data?.id) return { ok: false, error: 'Profile not found.', status: 404 }
  const chart = asChart(data.natal_chart)
  if (!data.birth_date || !chart) {
    return { ok: false, error: 'The timeline is drawn from your birth chart. Finish setup so the chart can be calculated.', status: 409 }
  }
  return {
    ok: true,
    profile: data as TimelineProfile,
    chart,
  }
}

function cycleBirth(profile: TimelineProfile): CycleBirth {
  return {
    date: profile.birth_date!,
    time: profile.birth_time,
    timeUnknown: !!profile.birth_time_unknown || !profile.birth_time,
    timezone: profile.birth_tz,
  }
}

export function buildOverview(profile: TimelineProfile, chart: NatalChart, today: string): TimelineOverview {
  const horizon = lifeHorizon(profile.birth_date!, today)
  const key = `overview:${profile.id}:${profile.birth_date}:${chart.sun.longitude.toFixed(4)}:${horizon.to}`
  const cached = cacheGet<TimelineOverview>(key)
  if (cached) return { ...cached, today }
  const cycles = computeLongCycles({
    chart,
    birth: cycleBirth(profile),
    from: horizon.from,
    to: horizon.to,
  })
  const transits = coarseTransitWindows(chart, horizon.from, horizon.to)
  return cacheSet(key, {
    birthDate: profile.birth_date!,
    horizon,
    today,
    cycles,
    transits,
    birthTimeKnown: cycles.birthTimeKnown,
  })
}

async function loadConsent(db: SupabaseClient): Promise<SourceConsent> {
  const result = await db.from('context_preferences').select(CONSENT_COLUMNS).maybeSingle()
  return consentFrom({
    data: (result.data as { include_check_ins?: boolean | null; include_plans?: boolean | null } | null) ?? null,
    error: result.error,
  })
}

export async function loadDetail(opts: {
  db: SupabaseClient
  profile: TimelineProfile
  chart: NatalChart
  today: string
  from?: string
  to?: string
  date?: string
  zoom?: TimelineZoom
}): Promise<TimelineDetail> {
  const overview = buildOverview(opts.profile, opts.chart, opts.today)
  const range = resolveDetailRange({
    from: opts.from,
    to: opts.to,
    date: opts.date ?? opts.today,
    zoom: opts.zoom,
    horizonFrom: overview.horizon.from,
    horizonTo: overview.horizon.to,
  })
  const { from, to, date } = range
  const transitWindow = transitDetailWindow(date, from, to)

  const errors: LayerError[] = []
  const consent = await loadConsent(opts.db)

  const [checkPaged, journalPaged, planPaged, momentPaged, forecastPaged, followedPaged] = await Promise.all([
    loadPaged((a, b) =>
      opts.db
        .from('daily_logs')
        .select('id, log_date, energy_level, mood_tag')
        .gte('log_date', from)
        .lte('log_date', to)
        .order('log_date')
        .order('id')
        .range(a, b),
    ),
    loadPaged((a, b) =>
      opts.db
        .from('journal_entries')
        .select('id, entry_date, title, mood_tag')
        .gte('entry_date', from)
        .lte('entry_date', to)
        .order('entry_date')
        .order('id')
        .range(a, b),
    ),
    loadPaged((a, b) =>
      opts.db
        .from('plan_items')
        .select('id, item_date, title, completed_at')
        .gte('item_date', from)
        .lte('item_date', to)
        .order('item_date')
        .order('id')
        .range(a, b),
    ),
    loadPaged((a, b) =>
      opts.db
        .from('personal_moments')
        .select('id, day, kind, title')
        .gte('day', from)
        .lte('day', to)
        .order('day')
        .order('id')
        .range(a, b),
    ),
    loadPaged((a, b) =>
      opts.db
        .from('forecasts')
        .select('id, title, astrologer, starts, ends')
        .lte('starts', to)
        .gte('ends', from)
        .order('starts')
        .order('id')
        .range(a, b),
    ),
    loadPaged((a, b) =>
      opts.db
        .from('forecast_moments')
        .select('id, forecast_id, title, period_start, period_end')
        .lte('period_start', to)
        .gte('period_end', from)
        .order('period_start')
        .order('id')
        .range(a, b),
    ),
  ])

  const checkIns = (checkPaged.error ? [] : checkPaged.rows) as CheckInRow[]
  if (checkPaged.error) errors.push({ layer: 'check-ins', message: 'Check-ins for this stretch could not be loaded.' })

  const journal: JournalMark[] = journalPaged.error
    ? []
    : (journalPaged.rows as Array<{ id: string; entry_date: string; title: string | null; mood_tag: string | null }>).map((row) => ({
        id: row.id,
        entry_date: row.entry_date,
        title: row.title,
        excerpt: '',
        mood_tag: row.mood_tag,
      }))
  if (journalPaged.error) errors.push({ layer: 'journal', message: 'Journal entries for this stretch could not be loaded.' })

  const plans = (planPaged.error ? [] : planPaged.rows) as PlanRow[]
  if (planPaged.error) errors.push({ layer: 'plans', message: 'Plans for this stretch could not be loaded.' })

  const moments = (momentPaged.error ? [] : momentPaged.rows) as MomentMark[]
  if (momentPaged.error) errors.push({ layer: 'life-events', message: 'Life events for this stretch could not be loaded.' })

  const forecasts: ForecastMark[] = []
  if (forecastPaged.error) {
    errors.push({ layer: 'forecasts', message: 'Forecasts for this stretch could not be loaded.' })
  } else {
    for (const row of forecastPaged.rows as Array<{ id: string; title: string; astrologer: string; starts: string; ends: string }>) {
      forecasts.push({ id: row.id, title: row.title, astrologer: row.astrologer, start: row.starts, end: row.ends })
    }
  }

  if (followedPaged.error) {
    if (!forecastPaged.error) errors.push({ layer: 'forecasts', message: 'Followed forecast moments for this stretch could not be loaded.' })
  } else {
    const followedRows = followedPaged.rows as Array<{
      id: string
      forecast_id: string
      title: string
      period_start: string
      period_end: string
    }>
    const ids = Array.from(new Set(followedRows.map((r) => r.forecast_id)))
    const names = new Map<string, string>()
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100)
      const followed = await loadPaged((a, b) =>
        opts.db.from('followed_forecasts').select('id, channel_name, title').in('id', chunk).order('id').range(a, b),
      )
      if (!followed.error) {
        for (const row of followed.rows as Array<{ id: string; channel_name: string; title: string }>) {
          names.set(row.id, row.channel_name || row.title)
        }
      }
    }
    for (const row of followedRows) {
      forecasts.push({
        id: row.id,
        title: row.title,
        astrologer: names.get(row.forecast_id) ?? 'Followed forecast',
        start: row.period_start,
        end: row.period_end,
      })
    }
  }

  const recordsTruncated =
    checkPaged.truncated ||
    journalPaged.truncated ||
    planPaged.truncated ||
    momentPaged.truncated ||
    forecastPaged.truncated ||
    followedPaged.truncated

  const birth = cycleBirth(opts.profile)
  const progressed =
    overview.cycles.birthTimeKnown && birth.time && birth.timezone
      ? progressedAt({ date: birth.date, time: birth.time, timezone: birth.timezone }, date)
      : null

  return {
    from,
    to,
    date,
    sky: skyOnDate(date, opts.chart),
    transits: detailTransitWindows(opts.chart, transitWindow.from, transitWindow.to),
    transitFrom: transitWindow.from,
    transitTo: transitWindow.to,
    transitPartial: transitWindow.partial,
    recordsTruncated,
    checkIns,
    journal,
    plans,
    moments,
    forecasts,
    derived: deriveNotes({
      checkIns,
      plans,
      allowCheckIns: consent.checkIns,
      allowPlans: consent.plans,
    }),
    consent,
    releasing: releasingAt(overview.cycles.releasing, date),
    progressed,
    errors,
  }
}

export function boundRange(from: string, to: string, horizonFrom: string, horizonTo: string): { from: string; to: string } {
  return {
    from: clampDate(from, horizonFrom, horizonTo),
    to: clampDate(maxDate(from, to), horizonFrom, horizonTo),
  }
}
