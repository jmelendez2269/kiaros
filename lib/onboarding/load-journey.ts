import 'server-only'

import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { deriveAstrologicalYearWord } from '@/lib/astrology/year-word'
import { isChart } from '@/lib/journey/build-year'
import { journeyForecasts, journeyYearFor } from '@/lib/journey/load'
import { glimpseOf } from '@/lib/journey/year'
import { collectiveCycles, personalCyclesBetween } from '@/lib/sky-cycles/load'
import { createServerSupabase } from '@/lib/supabase/server'
import type { OnboardingContext } from './journey'
import { weekSky } from './week-sky'

/** What onboarding shows after the chart. Members without a planner get a glimpse and nothing else. */
export async function onboardingContext(o: { profileId: string | null; clerkId?: string; chart: unknown; birthDate: string | null; year: number; today: string; full: boolean }): Promise<OnboardingContext> {
  const chart = isChart(o.chart) ? o.chart : null
  const sky = journeyYearFor({ year: o.year, chart, birthDate: o.birthDate })
  const cycles = [...collectiveCycles(), ...(chart ? personalCyclesBetween(chart, o.today, o.today) : [])]
  const word = o.full && chart && !chart.birthTimeUnknown ? deriveAstrologicalYearWord({ birthDate: o.birthDate, natalChart: chart, planYear: o.year }) : null
  const open = o.full && (!o.clerkId || !(await requireActivePlannerAccess(o.clerkId)))
  return {
    // Offered only when the member's own access to Self-discovery works.
    studies: open && (!o.profileId || !(await (await createServerSupabase()).from('personal_studies').select('id').eq('user_id', o.profileId).limit(1)).error),
    today: o.today,
    year: o.year,
    sky: sky && !o.full ? glimpseOf(sky) : sky,
    week: weekSky(o.today, chart, cycles),
    forecasts: !open ? null : o.profileId ? await journeyForecasts(o.profileId, o.year) : [],
    word: word ? { word: word.word, rationale: word.rationale } : null,
  }
}
