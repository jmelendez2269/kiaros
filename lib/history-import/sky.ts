import {
  computeNatalChart,
  computeYearEphemeris,
  getDailyLongitudesForDate,
  lonToSign,
} from '@/lib/ephemeris'
import { getLunarPhaseLabel } from '@/lib/ephemeris/astronomia-adapter'
import { humanizeLunarPhase } from '@/lib/journal/intelligence'
import type { HouseSystem, NatalChart } from '@/types/blueprint'

export type SkyStamp = {
  date: string
  moon: string
  moonSign: string
  transits: string
}

export type ProfileSkyInput = {
  id: string
  natal_chart: unknown
  house_system: string | null
  birth_date: string | null
  birth_time: string | null
  birth_time_unknown: boolean | null
  birth_tz: string | null
  birth_lat: number | null
  birth_lng: number | null
}

export function resolveNatalChart(profile: ProfileSkyInput): NatalChart | null {
  const existing = profile.natal_chart as NatalChart | null
  if (existing && typeof existing === 'object' && existing.sun) return existing
  if (!profile.birth_date || profile.birth_lat == null || profile.birth_lng == null) return null
  try {
    return computeNatalChart(
      {
        date: profile.birth_date,
        time: profile.birth_time ?? null,
        timezone: profile.birth_tz ?? null,
        lat: profile.birth_lat,
        lng: profile.birth_lng,
        timeUnknown: profile.birth_time_unknown ?? false,
      },
      (profile.house_system as HouseSystem | null) ?? 'whole_sign',
    )
  } catch {
    return null
  }
}

export function stampSky(date: string, natal: NatalChart | null, userId: string): SkyStamp {
  const lons = getDailyLongitudesForDate(date)
  const moonSign = lonToSign(lons.moon)
  const phase = humanizeLunarPhase(getLunarPhaseLabel(lons.sun, lons.moon))
  let transits = ''
  if (natal) {
    try {
      const year = Number(date.slice(0, 4))
      const day = computeYearEphemeris({
        userId,
        natalChart: natal,
        startDate: date,
        endDate: date,
        year,
      }).days[0]
      if (day) {
        transits = day.transits
          .slice()
          .sort((a, b) => a.orb - b.orb)
          .slice(0, 6)
          .map((t) => `${t.planet} ${t.aspect} natal ${t.natalPlanet}`)
          .join('; ')
        return {
          date,
          moon: `${humanizeLunarPhase(day.moon.lunarPhase)} Moon in ${day.moon.sign}`,
          moonSign: day.moon.sign,
          transits,
        }
      }
    } catch {
      // Fall through to the moon-only stamp.
    }
  }
  return {
    date,
    moon: `${phase} Moon in ${moonSign}`,
    moonSign,
    transits,
  }
}
