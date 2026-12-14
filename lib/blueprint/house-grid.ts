/**
 * The year by house: how much of the real sky passes through each of the
 * member's twelve houses in a plan year. Calculated, never generated, so
 * every existing Blueprint shows it and nothing here is the model's guess.
 *
 * What lights a house:
 *  - a slow planet (Jupiter to Pluto) passing through it, weighted by how
 *    much of the year it stays, from the app's daily longitude table
 *  - an eclipse landing in it (lib/blueprint/year-anchors.ts)
 *  - the profection year pointing at it (year-anchors.ts)
 * Natal planets are shown, but they are there every year, so they don't
 * light a house on their own.
 *
 * A house with nothing passing through is "fallow": resting, not empty.
 *
 * Without a birth time there is no rising sign, so houses are counted from
 * the Sun's sign ("solar houses") and the page says so.
 */

import { allAreaDefinitions, slugifyAreaName } from '@/lib/areas'
import { lonToSign } from '@/lib/ephemeris/astronomia-adapter'
import slowData from '@/lib/sky-cycles/data/slow-longitudes.json'
import { ZODIAC_SIGNS, type NatalChart, type Planet, type ZodiacSign } from '@/types/blueprint'
import { blueprintYearAnchors, HOUSE_TOPIC, natalHouseOf, type ProfectionPeriod, type YearEclipse } from './year-anchors'

export type SlowPlanet = 'Jupiter' | 'Saturn' | 'Uranus' | 'Neptune' | 'Pluto'
export type HouseLevel = 'fallow' | 'stirring' | 'lit' | 'bright'
export type HouseBasis = 'chart' | 'solar'

export interface DateSpan {
  /** First and last day, inclusive (YYYY-MM-DD). */
  from: string
  to: string
}

export interface HousePassage {
  planet: SlowPlanet
  /** Each stretch the planet spends in the house; a retrograde can bring it back. */
  spans: DateSpan[]
  days: number
}

export interface HouseEclipse {
  date: string
  kind: YearEclipse['kind']
  type: YearEclipse['type']
  faint: boolean
}

export interface HouseArea {
  slug: string
  name: string
  goals: string[]
}

export interface HouseCell {
  house: number
  /** Short label, e.g. "Home & roots". */
  label: string
  /** Plain words, e.g. "home, family and emotional grounding". */
  topic: string
  sign: ZodiacSign
  natal: Planet[]
  passages: HousePassage[]
  eclipses: HouseEclipse[]
  profection: (DateSpan & { lord: Planet }) | null
  score: number
  level: HouseLevel
  /** What lights it, strongest first, e.g. ["Saturn all year", "Eclipse Aug 12"]. */
  reasons: string[]
  /** One sentence on what that means here. */
  lead: string
  /** The member's own areas with active goals that live in this house. */
  areas: HouseArea[]
}

export interface HouseGrid {
  year: number
  basis: HouseBasis
  cells: HouseCell[]
}

export interface HouseGridGoal {
  title: string
  /** The goal category's name, matched to an area in lib/areas.ts. */
  areaName: string
}

export type SlowSeries = Array<{ date: string; lons: Record<SlowPlanet, number> }>

export const HOUSE_LABEL: Record<number, string> = {
  1: 'Self & body', 2: 'Money & worth', 3: 'Mind & everyday', 4: 'Home & roots',
  5: 'Creativity & joy', 6: 'Work & wellbeing', 7: 'Partnership', 8: 'Shared & hidden',
  9: 'Meaning & travel', 10: 'Vocation & standing', 11: 'Friends & future', 12: 'Rest & release',
}

export const SLOW_PLANETS: SlowPlanet[] = ['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto']

/** How strongly a full year of each planet lights a house. */
const PLANET_WEIGHT: Record<SlowPlanet, number> = { Jupiter: 3, Saturn: 3, Uranus: 2, Neptune: 1.5, Pluto: 2 }
const ECLIPSE_WEIGHT = 2
const FAINT_ECLIPSE_WEIGHT = 0.75
const PROFECTION_WEIGHT = 3

/** What each source is read as doing in a house. Plain and non-predictive. */
const PLANET_LEAD: Record<SlowPlanet, (topic: string) => string> = {
  Jupiter: (t) => `Jupiter widens ${t}: room to grow, learn and say yes`,
  Saturn: (t) => `Saturn asks for structure in ${t}: steady commitments, honest limits, slower and sturdier building`,
  Uranus: (t) => `Uranus loosens ${t}: change, freedom and the unexpected`,
  Neptune: (t) => `Neptune softens the edges of ${t}: intuition and imagination, with boundaries that need care`,
  Pluto: (t) => `Pluto works slowly through ${t}: deep change, and letting go of what has run its course`,
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function shortDay(date: string): string {
  return `${MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8, 10))}`
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
}

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

const SLOW = slowData as { from: string; lons: number[][] }

/** Daily slow-planet longitudes for a calendar year, from the generated table. Empty outside its range. */
export function slowSeriesForYear(year: number): SlowSeries {
  const from = `${year}-01-01`
  const to = `${year}-12-31`
  const start = Math.max(0, daysBetween(SLOW.from, from))
  const end = Math.min(SLOW.lons.length - 1, daysBetween(SLOW.from, to))
  const series: SlowSeries = []
  for (let i = start; i <= end; i++) {
    const [Jupiter, Saturn, Uranus, Neptune, Pluto] = SLOW.lons[i]
    series.push({ date: addDays(SLOW.from, i), lons: { Jupiter, Saturn, Uranus, Neptune, Pluto } })
  }
  return series
}

/** A function from longitude to house for this chart, and which basis it uses. */
export function houseLocator(chart: NatalChart): { basis: HouseBasis; houseOf: (lon: number) => number; signOf: (house: number) => ZodiacSign } {
  if (!chart.birthTimeUnknown) {
    const cusps = chart.houseCusps && chart.houseCusps.length === 12 ? chart.houseCusps : null
    const rising = ZODIAC_SIGNS.indexOf(chart.rising)
    return {
      basis: 'chart',
      houseOf: (lon) => natalHouseOf(lon, chart) ?? 1,
      signOf: (house) => (cusps ? lonToSign(cusps[house - 1]) : ZODIAC_SIGNS[(rising + house - 1) % 12]),
    }
  }
  const sun = ZODIAC_SIGNS.indexOf(lonToSign(chart.sun.longitude))
  return {
    basis: 'solar',
    houseOf: (lon) => ((ZODIAC_SIGNS.indexOf(lonToSign(lon)) - sun + 12) % 12) + 1,
    signOf: (house) => ZODIAC_SIGNS[(sun + house - 1) % 12],
  }
}

const NATAL_KEYS: Array<[Planet, keyof NatalChart]> = [
  ['Sun', 'sun'], ['Moon', 'moon'], ['Mercury', 'mercury'], ['Venus', 'venus'], ['Mars', 'mars'],
  ['Jupiter', 'jupiter'], ['Saturn', 'saturn'], ['Uranus', 'uranus'], ['Neptune', 'neptune'], ['Pluto', 'pluto'],
]

/** Each slow planet's stretches in each house across the series. */
export function passagesByHouse(series: SlowSeries, houseOf: (lon: number) => number): Map<number, HousePassage[]> {
  const out = new Map<number, HousePassage[]>()
  for (const planet of SLOW_PLANETS) {
    const byHouse = new Map<number, DateSpan[]>()
    let current: { house: number; span: DateSpan } | null = null
    for (const day of series) {
      const house = houseOf(day.lons[planet])
      if (current && current.house === house) {
        current.span.to = day.date
        continue
      }
      current = { house, span: { from: day.date, to: day.date } }
      const spans = byHouse.get(house) ?? []
      spans.push(current.span)
      byHouse.set(house, spans)
    }
    for (const [house, spans] of Array.from(byHouse.entries())) {
      const days = spans.reduce((n, s) => n + daysBetween(s.from, s.to) + 1, 0)
      const list = out.get(house) ?? []
      list.push({ planet, spans, days })
      out.set(house, list)
    }
  }
  return out
}

/** "all year", "until Jun 29", "from Jun 30", or "Mar 4 – Sep 2", joined for several stretches. */
export function spanWords(spans: DateSpan[], year: number): string {
  const start = `${year}-01-01`
  const end = `${year}-12-31`
  return spans
    .map((s) => {
      if (s.from <= start && s.to >= end) return 'all year'
      if (s.from <= start) return `until ${shortDay(s.to)}`
      if (s.to >= end) return `from ${shortDay(s.from)}`
      return `${shortDay(s.from)} – ${shortDay(s.to)}`
    })
    .join(', and ')
}

export function levelFor(score: number): HouseLevel {
  if (score <= 0) return 'fallow'
  if (score < 1.2) return 'stirring'
  if (score < 3.5) return 'lit'
  return 'bright'
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** The member's areas with active goals, grouped by the houses each area lives in. */
function areasByHouse(goals: HouseGridGoal[]): Map<number, HouseArea[]> {
  const out = new Map<number, HouseArea[]>()
  const areas = allAreaDefinitions()
  for (const area of areas) {
    const own = goals.filter((g) => slugifyAreaName(g.areaName) === area.slug || g.areaName.trim().toLowerCase() === area.name.toLowerCase())
    if (own.length === 0) continue
    for (const house of area.primaryHouses) {
      const list = out.get(house) ?? []
      list.push({ slug: area.slug, name: area.name, goals: own.map((g) => g.title) })
      out.set(house, list)
    }
  }
  // An area's first house is its home, so it comes first.
  for (const [house, list] of Array.from(out.entries())) {
    const firstHouse = (slug: string) => areas.find((a) => a.slug === slug)?.primaryHouses[0] === house
    list.sort((a, b) => Number(firstHouse(b.slug)) - Number(firstHouse(a.slug)))
  }
  return out
}

export function buildHouseGrid(input: {
  chart: NatalChart
  year: number
  series: SlowSeries
  eclipses: YearEclipse[]
  profection: ProfectionPeriod[] | null
  goals: HouseGridGoal[]
}): HouseGrid {
  const { chart, year } = input
  const { basis, houseOf, signOf } = houseLocator(chart)
  const yearDays = daysBetween(`${year}-01-01`, `${year + 1}-01-01`)
  const passages = passagesByHouse(input.series, houseOf)
  const areas = areasByHouse(input.goals)

  const natal = new Map<number, Planet[]>()
  for (const [planet, key] of NATAL_KEYS) {
    const lon = (chart[key] as { longitude?: number } | undefined)?.longitude
    if (typeof lon !== 'number') continue
    const house = houseOf(lon)
    natal.set(house, [...(natal.get(house) ?? []), planet])
  }

  const cells: HouseCell[] = []
  for (let house = 1; house <= 12; house++) {
    const own = (passages.get(house) ?? []).sort((a, b) => PLANET_WEIGHT[b.planet] * b.days - PLANET_WEIGHT[a.planet] * a.days)
    const eclipses = input.eclipses
      .filter((e) => houseOf(e.longitude) === house)
      .map((e) => ({ date: e.date, kind: e.kind, type: e.type, faint: e.faint }))
    // Profections are whole-sign from the rising sign, so they only exist with a birth time.
    const prof = basis === 'chart' ? (input.profection ?? []).find((p) => p.house === house) ?? null : null
    const profection = prof ? { from: prof.from, to: prof.to, lord: prof.lord } : null

    const weighed: Array<{ weight: number; reason: string; lead: string }> = []
    for (const p of own) {
      weighed.push({
        weight: (PLANET_WEIGHT[p.planet] * p.days) / yearDays,
        reason: `${p.planet} ${spanWords(p.spans, year)}`,
        lead: PLANET_LEAD[p.planet](HOUSE_TOPIC[house]),
      })
    }
    for (const e of eclipses) {
      weighed.push({
        weight: e.faint ? FAINT_ECLIPSE_WEIGHT : ECLIPSE_WEIGHT,
        reason: `${e.faint ? 'Faint ' : ''}${e.kind} eclipse ${shortDay(e.date)}`,
        lead: e.faint
          ? `A faint eclipse touches ${HOUSE_TOPIC[house]}: something to notice rather than plan around`
          : `An eclipse lands in ${HOUSE_TOPIC[house]}: often read as a turning point, when things begin or wrap up faster than usual`,
      })
    }
    if (profection) {
      weighed.push({
        weight: (PROFECTION_WEIGHT * (daysBetween(profection.from, profection.to) + 1)) / yearDays,
        reason: `Profection year ${spanWords([profection], year)}`,
        lead: `Your profection year points here, so ${HOUSE_TOPIC[house]} is the year's topic, with ${profection.lord} as its lord`,
      })
    }
    weighed.sort((a, b) => b.weight - a.weight)
    const score = Math.round(weighed.reduce((n, w) => n + w.weight, 0) * 100) / 100
    const level = levelFor(score)

    cells.push({
      house,
      label: HOUSE_LABEL[house],
      topic: HOUSE_TOPIC[house],
      sign: signOf(house),
      natal: natal.get(house) ?? [],
      passages: own,
      eclipses,
      profection,
      score,
      level,
      reasons: weighed.map((w) => capitalise(w.reason)),
      lead: weighed.length
        ? `${weighed[0].lead}.`
        : 'Fallow this year. No slow planet or eclipse passes through, so this part of life can run on its own rhythm.',
      areas: areas.get(house) ?? [],
    })
  }
  return { year, basis, cells }
}

/** The cells for one area's houses, in the area's own order (its home house first). Empty for an area with no houses. */
export function areaHouseCells(grid: HouseGrid, areaName: string): HouseCell[] {
  const area = allAreaDefinitions().find(
    (a) => a.slug === slugifyAreaName(areaName) || a.name.toLowerCase() === areaName.trim().toLowerCase(),
  )
  if (!area) return []
  return area.primaryHouses.flatMap((house) => grid.cells.filter((c) => c.house === house))
}

/** The year by house for one chart and plan year, from the app's own ephemeris: the usual way to build one. */
export function houseGridForYear(input: { chart: NatalChart; birthDate: string | null; year: number; goals: HouseGridGoal[] }): HouseGrid {
  const anchors = blueprintYearAnchors(input.chart, input.birthDate, input.year)
  return buildHouseGrid({
    chart: input.chart,
    year: input.year,
    series: slowSeriesForYear(input.year),
    eclipses: anchors.eclipses,
    profection: anchors.profection,
    goals: input.goals,
  })
}
