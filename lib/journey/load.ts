import 'server-only'

import type { HouseGridGoal } from '@/lib/blueprint/house-grid'
import { isForecastsEnabled } from '@/lib/feature-flags'
import { listForecasts } from '@/lib/forecasts/service'
import { collectiveCycles, personalCyclesBetween } from '@/lib/sky-cycles/load'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { buildJourneyYear, isChart } from './build-year'
import type { JourneyForecast, JourneyYear } from './year'

/** The year ring for one chart. Null if it can't be calculated, so the journey carries on without it. */
export function journeyYearFor(input: { year: number; chart: unknown; birthDate: string | null; goals?: HouseGridGoal[] }): JourneyYear | null {
  try {
    const chart = isChart(input.chart) ? input.chart : null
    return buildJourneyYear({
      year: input.year,
      chart,
      birthDate: input.birthDate,
      collective: collectiveCycles(),
      personal: chart ? personalCyclesBetween(chart, `${input.year}-01-01`, `${input.year}-12-31`) : [],
      goals: input.goals ?? [],
    })
  } catch (err) {
    console.error('[journey] year sky unavailable', err instanceof Error ? err.message : err)
    return null
  }
}

/** Forecasts already followed for `year`, or null when forecasts are off or can't be read. */
export async function journeyForecasts(profileId: string, year: number): Promise<JourneyForecast[] | null> {
  if (!isForecastsEnabled()) return null
  const result = await listForecasts(profileId)
  if (!result.success) return null
  return result.data
    .filter((f) => f.plan_year === year)
    .map((f) => ({ id: f.id, title: f.title, astrologer: f.channel_name, read: !!f.read_at }))
}

/** The year ring for a member, from their saved chart. */
export async function loadJourneyYear(profileId: string, year: number, goals: HouseGridGoal[] = []): Promise<JourneyYear | null> {
  // Read the way the look-ahead page reads the chart (loadNatalChart), for the signed-in member only.
  const { data } = await createAdminSupabase().from('user_profiles').select('natal_chart, birth_date').eq('id', profileId).maybeSingle()
  return journeyYearFor({ year, chart: data?.natal_chart ?? null, birthDate: data?.birth_date ?? null, goals })
}
