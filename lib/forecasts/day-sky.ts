import { computeNatalChart } from '../ephemeris/astronomia-adapter'
import { computeYearEphemeris } from '../ephemeris/transit-calculator'
import type { NatalChart, HouseSystem, Planet, AspectType } from '../../types/blueprint'
import type { Tables } from '../../types/database'

const topics: Record<Planet, string> = {
  Sun: 'your sense of purpose',
  Moon: 'emotional needs and home life',
  Mercury: 'communication and learning',
  Venus: 'relationships and values',
  Mars: 'initiative and boundaries',
  Jupiter: 'growth and beliefs',
  Saturn: 'responsibility and structure',
  Uranus: 'freedom and change',
  Neptune: 'imagination and uncertainty',
  Pluto: 'power and letting go',
}
const questions: Record<AspectType, string> = {
  conjunction: 'What drew your attention',
  opposition: 'Did two different needs compete',
  square: 'Where, if anywhere, did you feel friction',
  trine: 'What came easily',
  sextile: 'Did you notice a small opportunity',
}
export function transitPrompt(planet: Planet, aspect: AspectType) {
  return questions[aspect] + ' around ' + topics[planet] + '?'
}

type Profile = Pick<
  Tables<'user_profiles'>,
  | 'id'
  | 'natal_chart'
  | 'birth_date'
  | 'birth_time'
  | 'birth_tz'
  | 'birth_time_unknown'
  | 'birth_lat'
  | 'birth_lng'
  | 'house_system'
>
export function profileChart(profile: Profile) {
  try {
    let natal = profile.natal_chart as unknown as NatalChart | null
    if (
      !natal &&
      profile.birth_date &&
      profile.birth_lat != null &&
      profile.birth_lng != null &&
      profile.birth_tz
    ) {
      natal = computeNatalChart(
        {
          date: profile.birth_date,
          time: profile.birth_time,
          timezone: profile.birth_tz,
          lat: profile.birth_lat,
          lng: profile.birth_lng,
          timeUnknown: profile.birth_time_unknown ?? false,
        },
        (profile.house_system ?? 'whole_sign') as HouseSystem,
      )
    }
    return natal
  } catch {
    return null
  }
}

export function daySky(profile: Profile, day: string, end = day) {
  try {
    const natal = profileChart(profile)
    if (!natal) return null
    const days = computeYearEphemeris({
      natalChart: natal,
      userId: profile.id,
      year: Number(day.slice(0, 4)),
      startDate: day,
      endDate: end,
    }).days
    const ordered = days.flatMap((d) => d.transits).sort((a, b) => a.orb - b.orb)
    const seen = new Set<string>()
    const transits = ordered.filter((t) => {
      if (days.length > 7 && !['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'].includes(t.planet))
        return false
      const key = [t.planet, t.aspect, t.natalPlanet].join(':')
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    const daily = days.flatMap((d) => [...d.transits].sort((a, b) => a.orb - b.orb).slice(0, 3))
    return { ...days[0], transits, daily, natal }
  } catch {
    return null
  }
}
