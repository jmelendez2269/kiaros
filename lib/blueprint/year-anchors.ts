/**
 * The year's anchors for a Blueprint: its eclipses, placed in the member's
 * chart, and the annual profection year with its Lord of the Year. Both are
 * calculated here from the ephemeris, never left for the model to work out,
 * so every tradition lens and the Blueprint page read the same facts.
 *
 * Eclipses use Meeus's algorithm (astronomia's eclipse module, ch. 54),
 * checked against every eclipse of 2024 to 2027. It reports the type
 * (total, annular, partial, penumbral). The one known miss is a lunar
 * eclipse so faint it is barely measurable (2027-07-18), which is fine for
 * planning: a faint eclipse is not something to plan around.
 */

import eclipse from 'astronomia/eclipse'
import {
  getMoonPhasesForYear,
  houseFromCusps,
  lonToDegreeInSign,
  lonToSign,
  normalizeDeg,
} from '@/lib/ephemeris/astronomia-adapter'
import { ZODIAC_SIGNS, type NatalChart, type Planet, type ZodiacSign } from '@/types/blueprint'

export type EclipseKind = 'solar' | 'lunar'
export type EclipseType = 'total' | 'annular' | 'hybrid' | 'partial' | 'penumbral'

export interface YearEclipse {
  /** UTC date and time of the new or full moon it falls on. */
  date: string
  timeUtc: string
  kind: EclipseKind
  type: EclipseType
  longitude: number
  sign: ZodiacSign
  /** 0–30 within the sign. */
  degree: number
  /** A penumbral lunar eclipse: barely visible, and not to be dramatised. */
  faint: boolean
}

export interface NatalTouch {
  point: Planet | 'Ascendant' | 'Midheaven'
  aspect: 'conjunction' | 'opposition'
  orb: number
}

export interface ChartEclipse extends YearEclipse {
  /** The member's house it falls in; null when the birth time is unknown. */
  house: number | null
  /** Natal points it falls on or opposite, tightest first. */
  touches: NatalTouch[]
}

export interface ProfectionPeriod {
  /** First and last day (YYYY-MM-DD, inclusive) of this profection year inside the plan year. */
  from: string
  to: string
  age: number
  house: number
  sign: ZodiacSign
  lord: Planet
  /** Plain words for the house's topic, e.g. "home, family and emotional grounding". */
  topic: string
}

export interface BlueprintYearAnchors {
  eclipses: ChartEclipse[]
  /** Two periods (before and from the birthday), or one when the birthday is Jan 1; null when the birth time is unknown. */
  profection: ProfectionPeriod[] | null
}

const TYPE: Record<number, EclipseType | null> = { 0: null, 1: 'partial', 2: 'annular', 3: 'hybrid', 4: 'penumbral', 5: 'partial', 6: 'total' }

const SIGN_RULERS: Record<ZodiacSign, Planet> = {
  Aries: 'Mars', Taurus: 'Venus', Gemini: 'Mercury', Cancer: 'Moon',
  Leo: 'Sun', Virgo: 'Mercury', Libra: 'Venus', Scorpio: 'Mars',
  Sagittarius: 'Jupiter', Capricorn: 'Saturn', Aquarius: 'Saturn', Pisces: 'Jupiter',
}

/** House topics, matching the Year Ahead report's wording. */
export const HOUSE_TOPIC: Record<number, string> = {
  1: 'identity, vitality and self-definition',
  2: 'values, resources and stability',
  3: 'learning, communication and daily rhythm',
  4: 'home, family and emotional grounding',
  5: 'creativity, pleasure and being seen',
  6: 'craft, routines, service and wellbeing',
  7: 'partnership, collaboration and mutuality',
  8: 'shared resources, intimacy and transformation',
  9: 'meaning, study, travel and worldview',
  10: 'vocation, reputation and visible contribution',
  11: 'community, belonging and future vision',
  12: 'rest, retreat, healing and release',
}

const NATAL_PLANETS: Array<[Planet, keyof NatalChart]> = [
  ['Sun', 'sun'], ['Moon', 'moon'], ['Mercury', 'mercury'], ['Venus', 'venus'], ['Mars', 'mars'],
  ['Jupiter', 'jupiter'], ['Saturn', 'saturn'], ['Uranus', 'uranus'], ['Neptune', 'neptune'], ['Pluto', 'pluto'],
]
/** Orbs for an eclipse falling on, or opposite, a natal point. */
const CONJUNCTION_ORB = 5
const OPPOSITION_ORB = 3

function decimalYear(ms: number): number {
  const year = new Date(ms).getUTCFullYear()
  return year + (ms - Date.UTC(year, 0, 1)) / (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1))
}

function angularSep(a: number, b: number): number {
  const d = Math.abs(normalizeDeg(a - b))
  return d > 180 ? 360 - d : d
}

const eclipseCache = new Map<number, YearEclipse[]>()

/** Every solar and lunar eclipse in a calendar year, in date order. */
export function eclipsesInYear(year: number): YearEclipse[] {
  const hit = eclipseCache.get(year)
  if (hit) return hit
  const out: YearEclipse[] = []
  for (const phase of getMoonPhasesForYear(year)) {
    if (phase.phase !== 'new' && phase.phase !== 'full') continue
    if (!phase.date.startsWith(`${year}-`)) continue
    const ms = Date.parse(`${phase.date}T${phase.time}:00Z`)
    const result = phase.phase === 'new' ? eclipse.solar(decimalYear(ms)) : eclipse.lunar(decimalYear(ms))
    const type = TYPE[result.type ?? 0] ?? null
    if (!type) continue
    out.push({
      date: phase.date,
      timeUtc: phase.time,
      kind: phase.phase === 'new' ? 'solar' : 'lunar',
      type,
      longitude: phase.longitude,
      sign: lonToSign(phase.longitude),
      degree: lonToDegreeInSign(phase.longitude),
      faint: type === 'penumbral',
    })
  }
  out.sort((a, b) => a.date.localeCompare(b.date))
  eclipseCache.set(year, out)
  return out
}

/** The house a longitude falls in for this chart: its own cusps when it has them, else whole signs from the rising sign. */
export function natalHouseOf(longitude: number, natal: NatalChart): number | null {
  if (natal.birthTimeUnknown) return null
  if (natal.houseCusps && natal.houseCusps.length === 12) return houseFromCusps(longitude, natal.houseCusps)
  const rising = ZODIAC_SIGNS.indexOf(natal.rising)
  const sign = ZODIAC_SIGNS.indexOf(lonToSign(longitude))
  return ((sign - rising + 12) % 12) + 1
}

/** Natal points an eclipse falls on (within 5°) or opposite (within 3°), tightest first. */
export function natalTouches(longitude: number, natal: NatalChart): NatalTouch[] {
  const points: Array<[NatalTouch['point'], number]> = NATAL_PLANETS.map(([name, key]) => [name, (natal[key] as { longitude: number }).longitude])
  if (!natal.birthTimeUnknown && natal.ascendantLongitude !== undefined) points.push(['Ascendant', natal.ascendantLongitude])
  if (!natal.birthTimeUnknown && natal.midheavenLongitude !== undefined) points.push(['Midheaven', natal.midheavenLongitude])
  const touches: NatalTouch[] = []
  for (const [point, lon] of points) {
    const sep = angularSep(longitude, lon)
    if (sep <= CONJUNCTION_ORB) touches.push({ point, aspect: 'conjunction', orb: Number(sep.toFixed(1)) })
    else if (180 - sep <= OPPOSITION_ORB) touches.push({ point, aspect: 'opposition', orb: Number((180 - sep).toFixed(1)) })
  }
  return touches.sort((a, b) => a.orb - b.orb)
}

/** The plan year's eclipses, placed in this member's chart. */
export function chartEclipses(planYear: number, natal: NatalChart): ChartEclipse[] {
  return eclipsesInYear(planYear).map((e) => ({ ...e, house: natalHouseOf(e.longitude, natal), touches: natalTouches(e.longitude, natal) }))
}

function profectionAt(age: number, natal: NatalChart): Omit<ProfectionPeriod, 'from' | 'to'> {
  const house = (((age % 12) + 12) % 12) + 1
  const sign = ZODIAC_SIGNS[(ZODIAC_SIGNS.indexOf(natal.rising) + house - 1) % 12]
  return { age, house, sign, lord: SIGN_RULERS[sign], topic: HOUSE_TOPIC[house] }
}

function previousDay(date: string): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

/**
 * The annual profection years that run through the plan year. A profection
 * year runs birthday to birthday, so a calendar year holds the end of one and
 * the start of the next. Whole-sign houses from the rising sign, as the
 * technique is defined. Needs a known birth time (the rising sign); null otherwise.
 */
export function profectionYears(natal: NatalChart, birthDate: string, planYear: number): ProfectionPeriod[] | null {
  if (natal.birthTimeUnknown || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null
  const birthYear = Number(birthDate.slice(0, 4))
  const monthDay = birthDate.slice(5)
  // A Feb 29 birthday is kept on Feb 28 in common years.
  const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
  const birthday = `${planYear}-${monthDay === '02-29' && !isLeap(planYear) ? '02-28' : monthDay}`
  const ageFromBirthday = planYear - birthYear
  if (ageFromBirthday < 0) return null
  const after: ProfectionPeriod = { ...profectionAt(ageFromBirthday, natal), from: birthday, to: `${planYear}-12-31` }
  if (birthday === `${planYear}-01-01` || ageFromBirthday === 0) return [after]
  const before: ProfectionPeriod = { ...profectionAt(ageFromBirthday - 1, natal), from: `${planYear}-01-01`, to: previousDay(birthday) }
  return [before, after]
}

export function blueprintYearAnchors(natal: NatalChart, birthDate: string | null, planYear: number): BlueprintYearAnchors {
  return {
    eclipses: chartEclipses(planYear, natal),
    profection: birthDate ? profectionYears(natal, birthDate, planYear) : null,
  }
}

const TYPE_WORDS: Record<EclipseType, string> = {
  total: 'total', annular: 'annular', hybrid: 'hybrid (annular-total)', partial: 'partial', penumbral: 'penumbral (faint)',
}

/** One line per eclipse, e.g. "Annular solar eclipse 2027-02-06 at 17°36' Aquarius — your 7th house (partnership…); on your natal Venus (1.2°)". */
export function eclipseLine(e: ChartEclipse): string {
  const deg = Math.floor(e.degree), min = Math.round((e.degree - deg) * 60)
  const where = e.house ? ` — your ${ordinal(e.house)} house (${HOUSE_TOPIC[e.house]})` : ''
  const touches = e.touches.length ? `; ${e.touches.map((t) => `${t.aspect === 'conjunction' ? 'on' : 'opposite'} your natal ${t.point} (${t.orb}°)`).join(', ')}` : ''
  return `${capitalise(TYPE_WORDS[e.type])} ${e.kind} eclipse ${e.date} at ${deg}°${String(min).padStart(2, '0')}' ${e.sign}${where}${touches}`
}

export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th'
  return `${n}${s}`
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** The two sections the Blueprint prompt carries. Empty strings are left out by the caller. */
export function anchorsToPromptText(anchors: BlueprintYearAnchors): { eclipses: string; profection: string } {
  const eclipses = anchors.eclipses.length
    ? anchors.eclipses.map((e) => `  ${eclipseLine(e)}${e.faint ? ' — subtle; mention lightly, do not dramatise' : ''}`).join('\n')
    : '  No eclipses this year.'
  const profection = anchors.profection
    ? anchors.profection.map((p) => `  ${p.from} to ${p.to}: age ${p.age}, ${ordinal(p.house)}-house profection year (${p.sign}) — topic: ${p.topic}. Lord of the Year: ${p.lord}.`).join('\n')
    : '  Not calculated: the birth time is unknown, so the rising sign (and the profected house) cannot be known. Do not invent one.'
  return { eclipses, profection }
}
