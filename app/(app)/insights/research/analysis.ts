'use server'

import { auth } from '@clerk/nextjs/server'
import { z } from 'zod'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { createServerSupabase } from '@/lib/supabase/server'
import { profileChart } from '@/lib/forecasts/day-sky'
import { addDays } from '@/lib/reflections/periods'
import { ZODIAC_SIGNS } from '@/types/blueprint'
import { ASPECTS } from '@/lib/ephemeris/transit-calculator'
import {
  getDailyLongitudesForDate,
  houseFromCusps,
  type DailyPlanetLongitudes,
} from '@/lib/ephemeris/astronomia-adapter'
import { conditionFor } from '@/lib/studies/sky'
import { dateSeries, planets, validCondition } from '@/lib/studies/model'
import { shadowStages, transitStage, type SkyRule, type Buckets } from '@/lib/studies/advanced'

const planet = z.string().refine((v) => planets.includes(v))
const schema = z.object({
  kind: z.enum(['house', 'aspect', 'shadow', 'lunar_phase', 'lunar_sign', 'retrograde']),
  planet,
  natal: planet,
  aspect: z.string().max(24),
  orb: z.number().min(0.1).max(15),
  key: z.string().max(40),
})

// Only compute for the signed-in member’s own recorded dates. Chart coordinates
// and the VSOP tables never travel to the browser.
export async function researchSky(
  id: string,
  input: SkyRule,
): Promise<{ days: Buckets } | { error: string }> {
  const parsed = schema.safeParse(input)
  const { userId } = await auth()
  const invalid = { error: 'Check your comparison settings.' }
  if (!userId || !parsed.success || !z.string().uuid().safeParse(id).success) return invalid
  if (await requireActivePlannerAccess(userId)) return { error: 'An active planner is required.' }
  const db = await createServerSupabase()
  const { data: profile } = await db
    .from('user_profiles')
    .select(
      'id,natal_chart,birth_date,birth_time,birth_time_unknown,house_system,birth_lat,birth_lng,birth_tz',
    )
    .eq('clerk_user_id', userId)
    .single()
  if (!profile) return { error: 'Could not load your profile.' }
  const rule = parsed.data
  const days: Buckets = {}
  const dates: string[] = []
  for (;;) {
    const { data, error } = await db
      .from('study_observations')
      .select('day')
      .match({ user_id: profile.id, study_id: id })
      .order('day')
      .range(dates.length, dates.length + 499)
    if (error) return { error: 'Could not load your recorded days.' }
    dates.push(...data.map((d) => d.day))
    if (data.length < 500) break
  }
  if (!dates.length) return { error: 'Record your first answer to compare days.' }
  const body = rule.planet.toLowerCase() as keyof DailyPlanetLongitudes
  const longitude = (day: string) => getDailyLongitudesForDate(day)[body]
  switch (rule.kind) {
    case 'shadow': {
      if (!['Mercury', 'Venus', 'Mars'].includes(rule.planet)) return invalid
      const padding = rule.planet === 'Mercury' ? 55 : rule.planet === 'Venus' ? 100 : 210
      const recorded = new Set(dates)
      // Split widely separated dates to avoid scanning large empty gaps.
      for (let i = 0; i < dates.length; i++) {
        const start = addDays(dates[i], -padding)
        while (i + 1 < dates.length && dates[i + 1] <= addDays(dates[i], 2 * padding)) i++
        const range = dateSeries(start, addDays(dates[i], padding))
        const phases = shadowStages(range.map(longitude))
        range.forEach((day, j) => {
          if (recorded.has(day)) days[day] = phases[j]
        })
      }
      break
    }
    case 'house': {
      const chart = profileChart(profile)
      if (!chart || chart.birthTimeUnknown || profile.birth_time_unknown || !profile.birth_time)
        return { error: 'Add a known birth time to compare natal houses.' }
      const rising = ZODIAC_SIGNS.indexOf(chart.rising)
      const cusps = chart.houseCusps
      if (rising < 0 || (chart.houseSystem !== 'whole_sign' && cusps?.length !== 12))
        return { error: 'Refresh your birth chart to calculate houses.' }
      for (const day of dates) {
        const lon = longitude(day)
        days[day] =
          'House ' +
          (cusps?.length === 12
            ? houseFromCusps(lon, cusps)
            : ((Math.floor(lon / 30) - rising + 12) % 12) + 1)
      }
      break
    }
    case 'aspect': {
      const chart = profileChart(profile)
      const target = chart?.[rule.natal.toLowerCase() as keyof DailyPlanetLongitudes]?.longitude
      if (target == null || !Number.isFinite(target))
        return { error: 'Complete your chart before comparing transits.' }
      const aspect = ASPECTS.find((a) => a.type === rule.aspect)
      if (!aspect) return invalid
      const cache = new Map<string, number>()
      const at = (day: string) => {
        if (!cache.has(day)) cache.set(day, longitude(day))
        return cache.get(day)!
      }
      for (const day of dates)
        days[day] = transitStage(at(day), at(addDays(day, -1)), target, aspect.angle, rule.orb)
      break
    }
    default: {
      if (!validCondition(rule.kind, rule.key)) return invalid
      const match = conditionFor({ condition_type: rule.kind, condition_key: rule.key })
      for (const day of dates) days[day] = match(day) ? 'Present' : 'Absent'
    }
  }
  return { days }
}
