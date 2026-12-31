import {
  getDailyLongitudesForDate,
  getLunarPhaseLabel,
  getMoonIllumination,
  lonToDegreeInSign,
  lonToSign,
} from '@/lib/ephemeris/astronomia-adapter'
import { angularSep, ASPECTS } from '@/lib/ephemeris/transit-calculator'
import { eclipsesInYear } from '@/lib/blueprint/year-anchors'
import { DAY_RULER } from '@/lib/almanac/good-for'
import { humanizeLunarPhase } from '@/lib/journal/intelligence'
import type { NatalChart, Planet } from '@/types/blueprint'

const PLANETS: Planet[] = [
  'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto',
]
const RETROGRADE_PLANETS: Planet[] = [
  'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto',
]
const NATAL_KEYS: Array<{ planet: Planet; key: keyof NatalChart }> = [
  { planet: 'Sun', key: 'sun' },
  { planet: 'Moon', key: 'moon' },
  { planet: 'Mercury', key: 'mercury' },
  { planet: 'Venus', key: 'venus' },
  { planet: 'Mars', key: 'mars' },
  { planet: 'Jupiter', key: 'jupiter' },
  { planet: 'Saturn', key: 'saturn' },
  { planet: 'Uranus', key: 'uranus' },
  { planet: 'Neptune', key: 'neptune' },
  { planet: 'Pluto', key: 'pluto' },
]

export interface SkyPlanet {
  planet: Planet
  sign: string
  degree: number
  retrograde: boolean
}

export interface PersonalTransit {
  planet: Planet
  natalPlanet: Planet
  aspect: string
  orb: number
  applying: boolean
}

export interface SkyCardData {
  kind: 'sky'
  date: string
  moonPhase: string
  moonSign: string
  moonDegree: number
  illumination: number
  planetaryDay: string
  planets: SkyPlanet[]
  retrogrades: Planet[]
  eclipse: { kind: string; type: string; sign: string } | null
  transits: PersonalTransit[]
  calculated: true
}

function lonOf(date: string, planet: Planet): number {
  const lons = getDailyLongitudesForDate(date)
  return lons[planet.toLowerCase() as keyof typeof lons]
}

function addDays(date: string, days: number): string {
  const ms = Date.parse(`${date}T12:00:00Z`) + days * 86400000
  return new Date(ms).toISOString().slice(0, 10)
}

export function isRetrogradeOn(date: string, planet: Planet): boolean {
  if (planet === 'Sun' || planet === 'Moon') return false
  const today = lonOf(date, planet)
  const prev = lonOf(addDays(date, -2), planet)
  let diff = today - prev
  if (diff > 180) diff -= 360
  if (diff < -180) diff += 360
  return diff < -0.01
}

export function planetaryDayRuler(date: string): string {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay()
  return DAY_RULER[weekday] ?? 'Sun'
}

function natalLongitude(chart: NatalChart, planet: Planet): number | null {
  const key = planet.toLowerCase() as keyof NatalChart
  const pos = chart[key]
  if (!pos || typeof pos !== 'object' || !('longitude' in pos)) return null
  return typeof pos.longitude === 'number' ? pos.longitude : null
}

export function personalTransitsForDate(date: string, chart: NatalChart): PersonalTransit[] {
  const yesterday = addDays(date, -1)
  const out: PersonalTransit[] = []
  for (const transitPlanet of PLANETS) {
    const tLon = lonOf(date, transitPlanet)
    const tPrev = lonOf(yesterday, transitPlanet)
    for (const natal of NATAL_KEYS) {
      const nLon = natalLongitude(chart, natal.planet)
      if (nLon == null) continue
      for (const aspect of ASPECTS) {
        const sep = angularSep(tLon, nLon)
        const orb = Math.abs(sep - aspect.angle)
        if (orb > aspect.orb) continue
        const sepYesterday = angularSep(tPrev, nLon)
        const orbYesterday = Math.abs(sepYesterday - aspect.angle)
        out.push({
          planet: transitPlanet,
          natalPlanet: natal.planet,
          aspect: aspect.type,
          orb: Math.round(orb * 100) / 100,
          applying: orbYesterday > orb,
        })
        break
      }
    }
  }
  return out.sort((a, b) => a.orb - b.orb).slice(0, 12)
}

export function eclipseOnDate(date: string): SkyCardData['eclipse'] {
  const year = Number(date.slice(0, 4))
  const hit = eclipsesInYear(year).find((e) => e.date === date)
  if (!hit) return null
  return { kind: hit.kind, type: hit.type, sign: hit.sign }
}

export function calculateSkyForDate(date: string, chart: NatalChart | null): SkyCardData {
  const lons = getDailyLongitudesForDate(date)
  const moonPhase = humanizeLunarPhase(getLunarPhaseLabel(lons.sun, lons.moon))
  const planets: SkyPlanet[] = PLANETS.map((planet) => {
    const lon = lonOf(date, planet)
    return {
      planet,
      sign: lonToSign(lon),
      degree: Math.round(lonToDegreeInSign(lon) * 10) / 10,
      retrograde: RETROGRADE_PLANETS.includes(planet) ? isRetrogradeOn(date, planet) : false,
    }
  })
  return {
    kind: 'sky',
    date,
    moonPhase,
    moonSign: lonToSign(lons.moon),
    moonDegree: Math.round(lonToDegreeInSign(lons.moon) * 10) / 10,
    illumination: Math.round(getMoonIllumination(lons.sun, lons.moon) * 100) / 100,
    planetaryDay: planetaryDayRuler(date),
    planets,
    retrogrades: RETROGRADE_PLANETS.filter((p) => isRetrogradeOn(date, p)),
    eclipse: eclipseOnDate(date),
    transits: chart ? personalTransitsForDate(date, chart) : [],
    calculated: true,
  }
}
