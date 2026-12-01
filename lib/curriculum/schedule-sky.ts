import 'server-only'

import { createAdminSupabase } from '@/lib/supabase/admin'
import { getDailyLongitudesForDate } from '@/lib/ephemeris/astronomia-adapter'
import type { WeekBlueprint, YearEphemeris } from '@/types/blueprint'
import { addDaysISO, type DateRange, type EnergyWeek } from './schedule'

/**
 * Mercury retrograde stretches between two dates, from the cached year
 * ephemeris when there is one, else calculated day by day (cheap: one planet).
 */
function mercuryFromLongitudes(from: string, to: string): DateRange[] {
  const ranges: DateRange[] = []
  let prev = getDailyLongitudesForDate(addDaysISO(from, -1)).mercury
  let open: string | null = null
  for (let d = from; d <= to; d = addDaysISO(d, 1)) {
    const lon = getDailyLongitudesForDate(d).mercury
    let diff = lon - prev
    if (diff > 180) diff -= 360
    if (diff < -180) diff += 360
    if (diff < 0 && !open) open = d
    if (diff >= 0 && open) { ranges.push({ start: open, end: addDaysISO(d, -1) }); open = null }
    prev = lon
  }
  if (open) ranges.push({ start: open, end: to })
  return ranges
}

/**
 * What the scheduler reads about the sky and the member's year, for the dates
 * a course spans: each Blueprint week's energy and Mercury's retrogrades.
 * Never throws: with nothing loaded, the course is scheduled plainly.
 */
export async function loadScheduleSky(userId: string, from: string, to: string): Promise<{ energyWeeks: EnergyWeek[]; mercuryRetrograde: DateRange[] }> {
  const admin = createAdminSupabase()
  const years = [...new Set([Number(from.slice(0, 4)), Number(to.slice(0, 4))])]
  try {
    const [blueprintRes, ephemerisRes] = await Promise.all([
      admin.from('blueprints').select('plan_year, version, weeks').eq('user_id', userId).in('plan_year', years).eq('status', 'ready').order('version', { ascending: false }),
      admin.from('ephemeris_cache').select('year, data').eq('user_id', userId).in('year', years),
    ])

    const latestByYear = new Map<number, WeekBlueprint[]>()
    for (const row of blueprintRes.data ?? []) {
      if (!latestByYear.has(row.plan_year) && Array.isArray(row.weeks)) latestByYear.set(row.plan_year, row.weeks as unknown as WeekBlueprint[])
    }
    const energyWeeks = [...latestByYear.values()].flat()
      .filter((w) => w && typeof w.startDate === 'string' && typeof w.endDate === 'string' && w.endDate >= from && w.startDate <= to)
      .map((w) => ({ startDate: w.startDate, endDate: w.endDate, energyType: w.energyType }))

    const cached = (ephemerisRes.data ?? []).map((r) => r.data as unknown as YearEphemeris | null)
    const covered = years.every((y) => (ephemerisRes.data ?? []).some((r) => r.year === y))
    const mercuryRetrograde = covered
      ? cached.flatMap((e) => e?.retrogradePeriods ?? []).filter((p) => p.planet === 'Mercury' && p.endDate >= from && p.startDate <= to).map((p) => ({ start: p.startDate, end: p.endDate }))
      : mercuryFromLongitudes(from, to)

    return { energyWeeks, mercuryRetrograde }
  } catch (error) {
    console.error('[curriculum] schedule sky failed', error)
    return { energyWeeks: [], mercuryRetrograde: [] }
  }
}
