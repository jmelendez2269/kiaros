/** Calculated sky for a shared year. Pure over charts and the ephemeris. No AI. */
import { calculateCelestialConnection } from '@/lib/artifacts/celestial-connection/calculation'
import type { ConnectionRelationshipType } from '@/lib/artifacts/celestial-connection/contract'
import { getDailyLongitudesForDate } from '@/lib/ephemeris/astronomia-adapter'
import {
  addDays,
  angularSep,
  daysBetween,
  detectPersonalTransits,
  natalPointsFromChart,
  type SlowLongitudeSeries,
} from '@/lib/sky-cycles/detect'
import slowData from '@/lib/sky-cycles/data/slow-longitudes.json'
import type { NatalChart } from '@/types/blueprint'
import {
  MAX_WINDOWS,
  connectionLine,
  connectionReading,
  plainDomain,
  rewriteTransitTitle,
  type Purpose,
  type Relationship,
  type SharedConnection,
  type SharedTransit,
  type SharedWindow,
} from './model'

const SLOW = slowData as { from: string; lons: number[][] }

export interface BirthBits {
  displayName: string
  date: string
  time: string | null
  timeUnknown: boolean
  city: string
  timezone: string
  latitude: number
  longitude: number
}

function slowSeries(from: string, to: string): SlowLongitudeSeries {
  const startIdx = Math.max(0, daysBetween(SLOW.from, from))
  const endIdx = Math.min(SLOW.lons.length - 1, daysBetween(SLOW.from, to))
  const series: SlowLongitudeSeries = []
  for (let i = startIdx; i <= endIdx; i++) {
    const [jupiter, saturn, uranus, neptune, pluto] = SLOW.lons[i]
    series.push({ date: addDays(SLOW.from, i), lons: { jupiter, saturn, uranus, neptune, pluto } })
  }
  return series
}

export function yearTransits(chart: NatalChart, year: number, mine: boolean, otherName: string): SharedTransit[] {
  const from = `${year}-01-01`
  const to = `${year}-12-31`
  const cycles = detectPersonalTransits(slowSeries(addDays(from, -400), addDays(to, 200)), natalPointsFromChart(chart))
  return cycles
    .filter((cycle) => cycle.startDate <= to && (cycle.endDate || to) >= from)
    .map((cycle) => ({
      title: rewriteTransitTitle(cycle.title, mine, otherName),
      detail: cycle.subtitle,
      from: cycle.startDate < from ? from : cycle.startDate,
      to: !cycle.endDate || cycle.endDate > to ? to : cycle.endDate,
    }))
}

const RELATIONSHIP_FOR_CALC: Record<Relationship, ConnectionRelationshipType> = {
  partner: 'romantic',
  friend: 'friendship',
  cofounder: 'creative_partnership',
}

function personInput(person: BirthBits) {
  const time = person.timeUnknown ? null : person.time?.slice(0, 5) ?? null
  return {
    displayName: person.displayName.slice(0, 60) || 'Member',
    date: person.date,
    time,
    timeUnknown: person.timeUnknown || !time,
    place: {
      city: person.city.trim() || 'Unspecified',
      country: 'Unspecified',
      timezone: person.timezone,
      latitude: person.latitude,
      longitude: person.longitude,
    },
  }
}

export function chartConnections(
  a: BirthBits,
  b: BirthBits,
  relationship: Relationship,
  viewerIsA: boolean,
  otherName: string,
): { connections: SharedConnection[]; note: string } {
  try {
    const calc = calculateCelestialConnection({
      artifactId: 'connection_sharedyear01',
      relationshipType: RELATIONSHIP_FOR_CALC[relationship],
      personA: personInput(a),
      personB: personInput(b),
    })
    const connections = calc.signatures.map((signature) => {
      const myPoint = viewerIsA ? signature.personAPoint : signature.personBPoint
      const theirPoint = viewerIsA ? signature.personBPoint : signature.personAPoint
      return {
        title: plainDomain(signature.title).replace(/^\w/, (letter) => letter.toUpperCase()),
        line: connectionLine(true, myPoint, theirPoint, signature.aspect, otherName),
        reading: connectionReading(signature.tone, signature.title),
      }
    })
    const note = calc.precision.housesAvailable
      ? 'These contacts are calculated from both charts. Houses stay private.'
      : 'At least one birth time is unknown, so Moon contacts that depend on the hour are left out. Houses stay private.'
    return { connections, note }
  } catch {
    return {
      connections: [],
      note: 'The two charts did not yield three supported contacts. The year overlay still uses each person\'s calculated transits.',
    }
  }
}

type DaySky = {
  mercury: number
  venus: number
  mars: number
  jupiter: number
  saturn: number
}

const dayCache = new Map<string, DaySky>()
function daySky(date: string): DaySky {
  const hit = dayCache.get(date)
  if (hit) return hit
  const lons = getDailyLongitudesForDate(date)
  const sky = { mercury: lons.mercury, venus: lons.venus, mars: lons.mars, jupiter: lons.jupiter, saturn: lons.saturn }
  dayCache.set(date, sky)
  return sky
}

function mercuryRetrograde(date: string): boolean {
  const today = daySky(date).mercury
  const prev = daySky(addDays(date, -2)).mercury
  let diff = today - prev
  if (diff > 180) diff -= 360
  if (diff < -180) diff += 360
  return diff < 0
}

const HARD = [
  { aspect: 'square', angle: 90 },
  { aspect: 'opposition', angle: 180 },
] as const
const SOFT = [
  { aspect: 'trine', angle: 120 },
  { aspect: 'conjunction', angle: 0 },
] as const

interface Hit {
  planet: string
  aspect: string
  point: string
  hard: boolean
}

function hitsOn(chart: NatalChart, date: string): Hit[] {
  const sky = daySky(date)
  const points = natalPointsFromChart(chart)
  const bodies: Array<{ planet: string; lon: number }> = [
    { planet: 'Mercury', lon: sky.mercury },
    { planet: 'Venus', lon: sky.venus },
    { planet: 'Mars', lon: sky.mars },
    { planet: 'Jupiter', lon: sky.jupiter },
    { planet: 'Saturn', lon: sky.saturn },
  ]
  const hits: Hit[] = []
  for (const body of bodies) {
    for (const point of points) {
      for (const aspect of HARD) {
        if (Math.abs(angularSep(body.lon, point.longitude) - aspect.angle) <= 1.5) {
          hits.push({ planet: body.planet, aspect: aspect.aspect, point: point.point, hard: true })
        }
      }
      for (const aspect of SOFT) {
        if (Math.abs(angularSep(body.lon, point.longitude) - aspect.angle) <= 1.5) {
          hits.push({ planet: body.planet, aspect: aspect.aspect, point: point.point, hard: false })
        }
      }
    }
  }
  return hits
}

function pointWord(point: string): string {
  if (point === 'Ascendant') return 'rising'
  if (point === 'Midheaven') return 'midheaven'
  return point
}

function reasonFor(purpose: Purpose, chart: NatalChart, date: string): { ok: boolean; reasons: string[] } {
  const hits = hitsOn(chart, date)
  const retro = mercuryRetrograde(date)
  const reasons: string[] = []
  const hard = hits.filter((hit) => hit.hard && (hit.planet === 'Saturn' || hit.planet === 'Mars'))
  const softJupiter = hits.filter((hit) => !hit.hard && hit.planet === 'Jupiter')
  const softVenus = hits.filter((hit) => !hit.hard && hit.planet === 'Venus')
  const mercuryHits = hits.filter((hit) => hit.planet === 'Mercury')

  if (hard[0]) {
    reasons.push(`${hard[0].planet} ${hard[0].aspect === 'square' ? 'squares' : 'opposes'} ${pointWord(hard[0].point)} that day.`)
  }
  if (purpose === 'talk' && retro) reasons.push('Mercury is retrograde that day.')
  if (purpose === 'begin' && retro) reasons.push('Mercury is retrograde that day.')
  if (purpose === 'celebrate' && hits.some((hit) => hit.hard && hit.planet === 'Saturn')) {
    reasons.push('Saturn is in a hard aspect to the chart that day.')
  }

  let ok = hard.length === 0
  if (purpose === 'talk') ok = ok && !retro
  if (purpose === 'begin') ok = ok && !retro && (softJupiter.length > 0 || mercuryHits.some((hit) => !hit.hard) || hard.length === 0)
  if (purpose === 'travel') ok = hard.filter((hit) => hit.planet === 'Saturn').length === 0
  if (purpose === 'rest') ok = hard.length === 0
  if (purpose === 'celebrate') ok = ok && (softVenus.length > 0 || softJupiter.length > 0 || hard.length === 0)

  if (ok && reasons.length === 0) {
    if (softJupiter[0]) reasons.push(`Jupiter ${softJupiter[0].aspect === 'trine' ? 'trines' : 'meets'} ${pointWord(softJupiter[0].point)} that day.`)
    else if (softVenus[0] && purpose === 'celebrate') reasons.push(`Venus ${softVenus[0].aspect === 'trine' ? 'trines' : 'meets'} ${pointWord(softVenus[0].point)} that day.`)
    else reasons.push('No hard Mars or Saturn contact to the Sun, Moon, rising or midheaven that day.')
  }
  if (!ok && reasons.length === 0) reasons.push('The calculated sky that day is a poorer fit for this purpose.')
  return { ok, reasons: reasons.slice(0, 2) }
}

export function findSharedWindows(input: {
  chartA: NatalChart
  chartB: NatalChart
  nameA: string
  nameB: string
  purpose: Purpose
  from: string
  to: string
}): SharedWindow[] {
  const windows: SharedWindow[] = []
  let runStart: string | null = null
  let lastGood: string | null = null
  const close = (end: string) => {
    if (!runStart) return
    const days = daysBetween(runStart, end) + 1
    if (days >= 2) {
      const mid = addDays(runStart, Math.floor((days - 1) / 2))
      windows.push({
        from: runStart,
        to: end,
        days,
        people: [
          { name: input.nameA, reasons: reasonFor(input.purpose, input.chartA, mid).reasons },
          { name: input.nameB, reasons: reasonFor(input.purpose, input.chartB, mid).reasons },
        ],
      })
    }
    runStart = null
    lastGood = null
  }

  for (let date = input.from; date <= input.to; date = addDays(date, 1)) {
    const a = reasonFor(input.purpose, input.chartA, date)
    const b = reasonFor(input.purpose, input.chartB, date)
    if (a.ok && b.ok) {
      if (!runStart) runStart = date
      lastGood = date
    } else if (runStart && lastGood) {
      close(lastGood)
    }
  }
  if (runStart && lastGood) close(lastGood)

  return windows.sort((left, right) => right.days - left.days || left.from.localeCompare(right.from)).slice(0, MAX_WINDOWS)
}
