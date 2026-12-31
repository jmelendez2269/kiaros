/**
 * Score planetary-hour windows for one intention.
 * Magical mode from reports/Ritual timing scoring research.md, using only
 * factors that can be computed from the existing ephemeris and almanac libs.
 * Internal weights stay in this module. Callers receive word tiers and reasons.
 *
 * Entry point: scoreWindows. It does not read KIAROS_DATE_FINDER, the database,
 * or Next. The find-a-time page and actions check the flag before they call in.
 * Stelloquy can call scoreWindows directly with a place, a range, and a chart.
 */

import {
  getMoonIllumination,
  lonToSign,
  normalizeDeg,
  type ClassicalLongitudes,
} from '@/lib/ephemeris/astronomia-adapter'
import { type VoidOfCourseWindow } from '@/lib/ephemeris/moon-events'
import { angularSep } from '@/lib/ephemeris/transit-calculator'
import { DAY_RULER, SIGN_RULER, moonPhaseDirection, type MoonPhaseDirection } from '@/lib/almanac/good-for'
import { localMinutesSinceDate, type PlanetaryHourRuler } from '@/lib/planetary/planetary-hours'
import type { NatalChart, ZodiacSign } from '@/types/blueprint'
import { getTimingIntention, type TimingIntention, type TimingIntentionId } from './intentions'
import { dignityOf, dignityPhrase, dignityPoints } from './dignity'
import { eclipseCautionText, eclipsesNearLocalDate } from './eclipses'
import {
  cachedClassicalLongitudes,
  cachedHourBands,
  cachedMomentChart,
  cachedPlanetLongitude,
  cachedVoidWindows,
} from './sky-cache'
import {
  WAKING_END,
  WAKING_START,
  addDays,
  rangeDates,
  type Slot,
  type SuggestedWindow,
  type Tier,
  type TimingReason,
} from './model'

const CLASSICAL: Array<{ name: PlanetaryHourRuler; key: 'sun' | 'moon' | 'mercury' | 'venus' | 'mars' | 'jupiter' | 'saturn' }> = [
  { name: 'Sun', key: 'sun' },
  { name: 'Moon', key: 'moon' },
  { name: 'Mercury', key: 'mercury' },
  { name: 'Venus', key: 'venus' },
  { name: 'Mars', key: 'mars' },
  { name: 'Jupiter', key: 'jupiter' },
  { name: 'Saturn', key: 'saturn' },
]

const PLANET_KEY: Record<PlanetaryHourRuler, 'sun' | 'moon' | 'mercury' | 'venus' | 'mars' | 'jupiter' | 'saturn'> = {
  Sun: 'sun',
  Moon: 'moon',
  Mercury: 'mercury',
  Venus: 'venus',
  Mars: 'mars',
  Jupiter: 'jupiter',
  Saturn: 'saturn',
}

const LILLY_SOFT_VOID: ZodiacSign[] = ['Taurus', 'Cancer', 'Sagittarius', 'Pisces']
const ASPECT_ANGLES = [0, 60, 90, 120, 180] as const

export interface ScoreInput {
  intentionId: TimingIntentionId
  from: string
  to: string
  now: Date
  lat: number
  lng: number
  timeZone: string
  natalChart: NatalChart | null
  /** Modest additive nudges from personal tuning, keyed by window id after scoring. */
  tuning?: PersonalNudge[]
}

export interface PersonalNudge {
  moonSign?: ZodiacSign
  phase?: MoonPhaseDirection
  retrograde?: PlanetaryHourRuler
  hourRuler?: PlanetaryHourRuler
  delta: number
  note: string
}

interface Factor {
  points: number
  reason: TimingReason
  caution?: boolean
}

interface Candidate {
  id: string
  date: string
  startMinute: number
  endMinute: number
  start: Date
  end: Date
  mid: Date
  ruler: PlanetaryHourRuler
  isDaytime: boolean
  equalHours: boolean
  score: number
  factors: Factor[]
  caution: boolean
  moonSign: ZodiacSign
  phase: MoonPhaseDirection
  voidNow: boolean
}

function lonDelta(a: number, b: number): number {
  let d = a - b
  if (d > 180) d -= 360
  if (d < -180) d += 360
  return d
}

function isRetrograde(planet: PlanetaryHourRuler, ms: number, sky?: ClassicalLongitudes): boolean {
  if (planet === 'Sun' || planet === 'Moon') return false
  const key = PLANET_KEY[planet] as 'mercury' | 'venus' | 'mars' | 'jupiter' | 'saturn'
  const now = sky ? sky[key] : cachedPlanetLongitude(planet, ms)
  const prev = cachedPlanetLongitude(planet, ms - 2 * 86_400_000)
  return lonDelta(now, prev) < 0
}

function holdsBeginnings(intention: TimingIntention): boolean {
  return intention.polarity === 'increase' || intention.matterClass === 'beginnings' || intention.matterClass === 'favour'
}

function clock(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone })
    .format(at)
    .replace(' AM', 'am')
    .replace(' PM', 'pm')
}

function dayLabel(date: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone,
  }).format(new Date(`${date}T12:00:00Z`))
}

/** Instant of local midnight on `date` in `timeZone`. */
function localMidnight(date: string, timeZone: string): Date {
  const utc = new Date(`${date}T00:00:00Z`)
  const offsetMin = localMinutesSinceDate(utc, date, timeZone)
  return new Date(utc.getTime() - offsetMin * 60_000)
}

function instantAtMinute(date: string, minute: number, timeZone: string): Date {
  return new Date(localMidnight(date, timeZone).getTime() + minute * 60_000)
}

function localTimeHHmm(at: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(at)
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '12'
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00'
  return `${hour === '24' ? '00' : hour}:${minute}`
}

function localDateOf(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at)
}

function applying(
  moon: number,
  moonLater: number,
  planet: number,
  planetLater: number,
): { angle: number; orb: number } | null {
  const sep = angularSep(moon, planet)
  const later = angularSep(moonLater, planetLater)
  if (later >= sep - 0.01) return null
  let best: { angle: number; orb: number } | null = null
  for (const angle of ASPECT_ANGLES) {
    const orb = Math.abs(sep - angle)
    if (orb <= 13 && (!best || orb < best.orb)) best = { angle, orb }
  }
  return best
}

function isHard(angle: number): boolean {
  return angle === 90 || angle === 180
}

function article(word: string): string {
  return /^[aeiou]/i.test(word) ? 'an' : 'a'
}

function softNatal(a: number, b: number): boolean {
  const s = angularSep(a, b)
  return Math.abs(s - 120) <= 5 || Math.abs(s - 60) <= 4
}

function hardNatal(a: number, b: number): boolean {
  const s = angularSep(a, b)
  return s <= 6 || Math.abs(s - 90) <= 5 || Math.abs(s - 180) <= 6
}

function voidAt(windows: VoidOfCourseWindow[], at: Date): VoidOfCourseWindow | null {
  const t = at.getTime()
  return windows.find((w) => w.start.getTime() <= t && t < w.end.getTime()) ?? null
}

function moonInPlanetSign(moonSign: ZodiacSign, planet: PlanetaryHourRuler): boolean {
  return SIGN_RULER[moonSign] === planet
}

function polarityMatch(intention: TimingIntention, phase: MoonPhaseDirection): 'match' | 'mismatch' | 'still' {
  if (intention.polarity === 'still') return 'still'
  if (intention.polarity === 'increase') return phase === 'waxing' || phase === 'full' ? 'match' : 'mismatch'
  return phase === 'waning' || phase === 'dark' ? 'match' : 'mismatch'
}

function scoreCandidate(
  c: Omit<Candidate, 'score' | 'factors' | 'caution' | 'moonSign' | 'phase' | 'voidNow'>,
  intention: TimingIntention,
  voids: VoidOfCourseWindow[],
  natal: NatalChart | null,
  timeZone: string,
): Candidate {
  const ms = c.mid.getTime()
  const sky = cachedClassicalLongitudes(ms)
  const later = cachedClassicalLongitudes(ms + 40 * 60_000)
  const moonSign = lonToSign(sky.moon)
  const phase = moonPhaseDirection(sky.sun, sky.moon)
  const elong = normalizeDeg(sky.moon - sky.sun)
  const lit = Math.round(getMoonIllumination(sky.sun, sky.moon) * 100)
  const dayRuler = DAY_RULER[new Date(`${c.date}T00:00:00Z`).getUTCDay()]
  const primary = intention.planets.primary
  const secondary = intention.planets.secondary
  const primaryLon = sky[PLANET_KEY[primary]]
  const primarySign = lonToSign(primaryLon)
  const factors: Factor[] = []

  if (c.ruler === primary) {
    factors.push({
      points: 3,
      reason: {
        text: `Astrologers often read a ${primary} hour as fitting this kind of work. This hour runs ${clock(c.start, timeZone)} to ${clock(c.end, timeZone)}.`,
        basis: 'traditional',
      },
    })
  } else if (secondary && c.ruler === secondary) {
    factors.push({
      points: 1.5,
      reason: {
        text: `This is a ${secondary} hour, the second planet often paired with this intention.`,
        basis: intention.basis === 'modern' ? 'modern' : 'traditional',
      },
    })
  }

  if (dayRuler === primary) {
    factors.push({
      points: c.ruler === primary ? 2 : 1,
      reason: {
        text:
          c.ruler === primary
            ? `And it is ${primary}'s own day, so day and hour agree.`
            : `It is ${primary}'s day, even though the hour belongs to ${c.ruler}.`,
        basis: 'traditional',
      },
    })
  }

  const rank = dignityOf(primary, primarySign)
  const dPts = dignityPoints(rank)
  if (dPts !== 0) {
    factors.push({
      points: dPts,
      reason: { text: dignityPhrase(primary, primarySign, rank), basis: 'traditional' },
    })
  }

  if (primary !== 'Sun') {
    const sep = angularSep(primaryLon, sky.sun)
    if (sep <= 17 / 60) {
      factors.push({
        points: 3,
        reason: { text: `${primary} is cazimi, within 17 minutes of the Sun.`, basis: 'traditional' },
      })
    } else if (sep <= 8.5) {
      factors.push({
        points: -4,
        caution: true,
        reason: {
          text: `${primary} is hidden in the Sun's light, about ${sep.toFixed(0)} ${sep < 1.5 ? 'degree' : 'degrees'} away.`,
          basis: 'traditional',
        },
      })
    } else if (sep <= 17) {
      factors.push({
        points: -1.5,
        reason: { text: `${primary} is under the Sun's beams.`, basis: 'traditional' },
      })
    }
  }

  if (isRetrograde(primary, ms, sky)) {
    factors.push({
      points: -2,
      reason: {
        text: `${primary} is retrograde, which astrologers often read as better for returning to something than for starting.`,
        basis: 'traditional',
      },
    })
  }

  const pol = polarityMatch(intention, phase)
  if (pol === 'match') {
    factors.push({
      points: 2,
      reason: {
        text: `The Moon is ${phase}, ${lit}% lit. Astrologers often pair that with ${intention.polarity === 'increase' ? 'drawing in' : 'letting go'}.`,
        basis: 'traditional',
      },
    })
  } else if (pol === 'mismatch') {
    factors.push({
      points: -1,
      reason: {
        text: `The Moon is ${phase}, ${lit}% lit, which sits across this intention's usual direction.`,
        basis: intention.polarity === 'increase' ? 'traditional' : 'modern',
      },
    })
  }

  if (phase === 'dark' && intention.polarity === 'increase') {
    factors.push({
      points: -3,
      caution: true,
      reason: {
        text: `The Moon is still inside the Sun's light, about ${Math.min(elong, 360 - elong).toFixed(0)} degrees from the Sun. Kairos waits for the first crescent on increase work.`,
        basis: 'kairos',
      },
    })
  }

  let nextMeet: { planet: PlanetaryHourRuler; angle: number; orb: number } | null = null
  for (const body of CLASSICAL) {
    if (body.name === 'Moon') continue
    const hit = applying(sky.moon, later.moon, sky[body.key], later[body.key])
    if (hit && (!nextMeet || hit.orb < nextMeet.orb)) nextMeet = { planet: body.name, angle: hit.angle, orb: hit.orb }
  }
  if (nextMeet) {
    const aspectName =
      nextMeet.angle === 0 ? 'conjunction' : nextMeet.angle === 60 ? 'sextile' : nextMeet.angle === 90 ? 'square' : nextMeet.angle === 120 ? 'trine' : 'opposition'
    if (nextMeet.planet === 'Venus' || nextMeet.planet === 'Jupiter') {
      factors.push({
        points: 2,
        reason: {
          text: `The Moon's next meeting is ${article(aspectName)} ${aspectName} to ${nextMeet.planet}.`,
          basis: 'traditional',
        },
      })
    }
    if ((nextMeet.planet === 'Mars' || nextMeet.planet === 'Saturn') && isHard(nextMeet.angle)) {
      const sectMalefic = c.isDaytime ? 'Mars' : 'Saturn'
      const deal = nextMeet.angle === 180 && nextMeet.planet === sectMalefic
      factors.push({
        points: deal ? -5 : -2,
        caution: deal,
        reason: {
          text: `The Moon's next meeting is ${article(aspectName)} ${aspectName} to ${nextMeet.planet}.`,
          basis: 'traditional',
        },
      })
    }
  }

  if (moonSign === 'Taurus' || moonSign === 'Cancer') {
    factors.push({
      points: 1,
      reason: {
        text: `The Moon is in ${moonSign}, a sign modern lists often treat as steady for the Moon.`,
        basis: 'modern',
      },
    })
  } else if (moonSign === 'Scorpio' || moonSign === 'Capricorn') {
    const releaseSoft = intention.matterClass === 'release' && moonSign === 'Scorpio'
    factors.push({
      points: releaseSoft ? -0.5 : -1,
      reason: {
        text: releaseSoft
          ? `The Moon is in Scorpio. Some lists call that the Moon's fall; others use Scorpio for release. Traditions differ.`
          : `The Moon is in ${moonSign}, a sign modern lists often treat as harder for the Moon.`,
        basis: 'modern',
      },
    })
  }
  if (moonInPlanetSign(moonSign, primary)) {
    factors.push({
      points: 1,
      reason: {
        text: `The Moon is in ${moonSign}, a sign of ${primary}.`,
        basis: 'traditional',
      },
    })
  }

  const voc = voidAt(voids, c.mid)
  if (voc) {
    const beginnings = intention.polarity === 'increase' || intention.matterClass === 'beginnings'
    const soft = LILLY_SOFT_VOID.includes(moonSign)
    const pts = beginnings ? (soft ? -0.5 : -1) : 0
    factors.push({
      points: pts,
      reason: {
        text: `The Moon is between conversations until ${clock(voc.end, timeZone)}. That is often fine for rest and finishing, and slower for beginnings.`,
        basis: 'modern',
      },
    })
  }

  if (intention.matterClass === 'communication' && isRetrograde('Mercury', ms, sky)) {
    factors.push({
      points: -1.5,
      reason: {
        text: 'Mercury is retrograde. Many modern lists treat that as better for revising than for launching a message.',
        basis: 'modern',
      },
    })
  } else if ((intention.matterClass === 'rest' || intention.polarity === 'still') && isRetrograde('Mercury', ms, sky)) {
    factors.push({
      points: 0.5,
      reason: {
        text: 'Mercury is retrograde, which can suit review and reflection.',
        basis: 'modern',
      },
    })
  }

  if (holdsBeginnings(intention)) {
    const eclipse = eclipsesNearLocalDate(c.date, timeZone)[0]
    if (eclipse) {
      factors.push({
        points: -3,
        caution: true,
        reason: { text: eclipseCautionText(eclipse), basis: 'traditional' },
      })
    }
  }

  if (natal) {
    const natalPrimary = natal[PLANET_KEY[primary]]?.longitude
    const points = [natal.sun.longitude, natal.moon.longitude]
    if (natal.ascendantLongitude != null) points.push(natal.ascendantLongitude)
    if (natalPrimary != null) points.push(natalPrimary)
    const moonSoft = points.some((p) => softNatal(sky.moon, p))
    const planetSoft = points.some((p) => softNatal(primaryLon, p))
    const sectMaleficLon = c.isDaytime ? sky.mars : sky.saturn
    const maleficHard = points.some((p) => hardNatal(sectMaleficLon, p))
    let n = 0
    if (moonSoft || planetSoft) n += 1
    if (maleficHard) n -= 1
    n = Math.max(-1.5, Math.min(1.5, n))
    if (n !== 0) {
      factors.push({
        points: n,
        reason: {
          text:
            n > 0
              ? `Tonight's ${moonSoft ? 'Moon' : primary} makes a soft contact with your natal chart.`
              : `The ${c.isDaytime ? 'day' : 'night'} malefic is in hard contact with your natal chart.`,
          basis: 'traditional',
        },
      })
    }
  }

  const score = factors.reduce((s, f) => s + f.points, 0)
  return {
    ...c,
    score,
    factors,
    caution: factors.some((f) => f.caution),
    moonSign,
    phase,
    voidNow: !!voc,
  }
}

/** Angle factors only. The cheap pass already scored the sky for this window. */
function addAngles(
  c: Candidate,
  intention: TimingIntention,
  lat: number,
  lng: number,
  timeZone: string,
): Candidate {
  const ms = c.mid.getTime()
  const sky = cachedClassicalLongitudes(ms)
  const later = cachedClassicalLongitudes(ms + 40 * 60_000)
  const primary = intention.planets.primary
  const primaryLon = sky[PLANET_KEY[primary]]
  const factors = [...c.factors]
  try {
    const moment = cachedMomentChart({
      date: localDateOf(c.mid, timeZone),
      time: localTimeHHmm(c.mid, timeZone),
      timezone: timeZone,
      lat,
      lng,
    })
    const asc = moment.ascendantLongitude
    const mc = moment.midheavenLongitude
    if (asc != null && mc != null) {
      const near = (lon: number) => angularSep(lon, asc) <= 5 || angularSep(lon, mc) <= 5
      if (near(primaryLon)) {
        factors.push({
          points: 2,
          reason: {
            text: `${primary} is rising or culminating where you are.`,
            basis: 'traditional',
          },
        })
      }
      const sectMaleficLon = c.isDaytime ? sky.mars : sky.saturn
      if (angularSep(sectMaleficLon, asc) <= 3 || angularSep(sectMaleficLon, mc) <= 3) {
        factors.push({
          points: -5,
          caution: true,
          reason: {
            text: `${c.isDaytime ? 'Mars' : 'Saturn'} is on the horizon or the midheaven. Work with it gently.`,
            basis: 'traditional',
          },
        })
      }
      const helper = c.isDaytime ? sky.jupiter : sky.venus
      if (near(helper) || applying(sky.moon, later.moon, helper, c.isDaytime ? later.jupiter : later.venus)) {
        factors.push({
          points: 1,
          reason: {
            text: `${c.isDaytime ? 'Jupiter' : 'Venus'}, often read as the ${c.isDaytime ? 'day' : 'night'} helper, is in view of the Moon or an angle.`,
            basis: 'traditional',
          },
        })
      }
    }
  } catch {
    // Angles stay out if the moment chart cannot be computed.
  }
  return {
    ...c,
    factors,
    score: factors.reduce((s, f) => s + f.points, 0),
    caution: factors.some((f) => f.caution),
  }
}

function applyTuning(c: Candidate, nudges: PersonalNudge[] | undefined): { score: number; notes: string[] } {
  if (!nudges?.length) return { score: c.score, notes: [] }
  let delta = 0
  const notes: string[] = []
  for (const n of nudges) {
    let hit = false
    if (n.moonSign && c.moonSign === n.moonSign) hit = true
    if (n.phase && c.phase === n.phase) hit = true
    if (n.hourRuler && c.ruler === n.hourRuler) hit = true
    if (n.retrograde && isRetrograde(n.retrograde, c.mid.getTime())) hit = true
    if (!hit) continue
    delta += n.delta
    if (!notes.includes(n.note)) notes.push(n.note)
  }
  delta = Math.max(-1, Math.min(1, delta))
  return { score: c.score + delta, notes }
}

function assignTiers(candidates: Candidate[]): Map<string, Tier> {
  const clean = candidates.filter((c) => !c.caution).sort((a, b) => b.score - a.score)
  const n = clean.length
  const strongCut = n ? clean[Math.max(0, Math.ceil(n * 0.1) - 1)]?.score ?? Infinity : Infinity
  const goodCut = n ? clean[Math.max(0, Math.ceil(n * 0.35) - 1)]?.score ?? Infinity : Infinity
  const tiers = new Map<string, Tier>()
  for (const c of candidates) {
    if (!c.caution && c.score >= strongCut && n > 0) tiers.set(c.id, 'Strong')
    else if (!c.caution && c.score >= goodCut && n > 0) tiers.set(c.id, 'Good')
    else if (c.score > 0) tiers.set(c.id, 'Workable')
    else tiers.set(c.id, 'Gentle')
  }
  return tiers
}

function pickReasons(factors: Factor[]): { for: TimingReason[]; against: TimingReason[] } {
  const pos = factors.filter((f) => f.points > 0).sort((a, b) => b.points - a.points)
  const neg = factors.filter((f) => f.points < 0).sort((a, b) => a.points - b.points)
  const eclipse = neg.find((f) => f.caution && f.reason.text.includes('eclipse'))
  const against = eclipse
    ? [eclipse, ...neg.filter((f) => f !== eclipse)].slice(0, 3)
    : neg.slice(0, 2)
  return {
    for: pos.slice(0, 3).map((f) => f.reason),
    against: against.map((f) => f.reason),
  }
}

function adaptation(intention: TimingIntention, ruler: PlanetaryHourRuler): string | null {
  if (ruler === intention.planets.primary) return null
  return `This hour belongs to ${ruler}, not ${intention.planets.primary}. You can still keep the intention, and let the hour be what it is.`
}

function toWindow(
  c: Candidate,
  slot: Slot,
  tier: Tier,
  timeZone: string,
  intention: TimingIntention,
  hideStrongest: boolean,
): SuggestedWindow {
  const reasons = pickReasons(c.factors)
  const slotName = hideStrongest && slot === 'strongest' ? 'also' : slot
  return {
    id: c.id,
    slot: slotName,
    date: c.date,
    startMinute: c.startMinute,
    durationMinutes: Math.max(30, c.endMinute - c.startMinute),
    startIso: c.start.toISOString(),
    endIso: c.end.toISOString(),
    whenLabel: `${dayLabel(c.date, timeZone)}, ${clock(c.start, timeZone)} to ${clock(c.end, timeZone)}`,
    hourLabel: `${c.ruler} hour`,
    tier,
    reasonsFor: reasons.for,
    reasonsAgainst: reasons.against,
    adaptation: adaptation(intention, c.ruler),
    caution: c.caution,
  }
}

export interface ScoreOutput {
  windows: SuggestedWindow[]
  equalHours: boolean
  usedChart: boolean
  tuningNotes: string[]
  candidateCount: number
}

export function scoreWindows(input: ScoreInput, hideStrongest = false): ScoreOutput {
  const intention = getTimingIntention(input.intentionId)
  const dates = rangeDates(input.from, input.to)
  const rangeStart = instantAtMinute(input.from, 0, input.timeZone)
  const rangeEnd = instantAtMinute(addDays(input.to, 1), 0, input.timeZone)
  const voids = cachedVoidWindows(rangeStart, rangeEnd)
  const earliest = new Date(input.now.getTime() + 30 * 60_000)

  const raw: Array<Omit<Candidate, 'score' | 'factors' | 'caution' | 'moonSign' | 'phase' | 'voidNow'>> = []
  let equalHours = false
  for (const date of dates) {
    const bands = cachedHourBands({ date, lat: input.lat, lng: input.lng, timeZone: input.timeZone })
    if (bands.some((b) => b.equalHours)) equalHours = true
    for (const band of bands) {
      const startMinute = Math.max(band.startMinute, WAKING_START)
      const endMinute = Math.min(band.endMinute, WAKING_END)
      if (endMinute - startMinute < 20) continue
      const start = instantAtMinute(date, startMinute, input.timeZone)
      const end = instantAtMinute(date, endMinute, input.timeZone)
      if (end.getTime() <= earliest.getTime()) continue
      const mid = new Date((Math.max(start.getTime(), earliest.getTime()) + end.getTime()) / 2)
      raw.push({
        id: start.toISOString(),
        date,
        startMinute,
        endMinute,
        start,
        end,
        mid,
        ruler: band.ruler,
        isDaytime: band.isDaytime,
        equalHours: band.equalHours,
      })
    }
  }

  const cheap = raw.map((c) =>
    scoreCandidate(c, intention, voids, input.natalChart, input.timeZone),
  )
  cheap.sort((a, b) => b.score - a.score)
  const tonightDate = localDateOf(input.now, input.timeZone)
  const refineIds = new Set(cheap.slice(0, 48).map((c) => c.id))
  for (const c of cheap) if (c.date === tonightDate) refineIds.add(c.id)

  const refined = cheap.map((c) => {
    if (!refineIds.has(c.id)) return c
    return addAngles(c, intention, input.lat, input.lng, input.timeZone)
  })

  const tuningNotes: string[] = []
  const tuned = refined.map((c) => {
    const t = applyTuning(c, input.tuning)
    for (const n of t.notes) if (!tuningNotes.includes(n)) tuningNotes.push(n)
    return { ...c, score: t.score }
  })

  const tiers = assignTiers(tuned)
  const clean = tuned.filter((c) => !c.caution)
  const pool = clean.length ? clean : tuned
  const strongest = [...pool].sort((a, b) => b.score - a.score || a.start.getTime() - b.start.getTime())[0]

  const chronological = [...tuned].sort((a, b) => a.start.getTime() - b.start.getTime())
  let soonest = chronological.find((c) => !c.caution && (tiers.get(c.id) === 'Strong' || tiers.get(c.id) === 'Good'))
  let soonestSlot: Slot = 'soonest'
  if (soonest && strongest && soonest.id === strongest.id) {
    const next = chronological.find(
      (c) => c.id !== strongest.id && !c.caution && (tiers.get(c.id) === 'Strong' || tiers.get(c.id) === 'Good') && c.date !== strongest.date,
    ) ?? chronological.find((c) => c.id !== strongest.id && !c.caution && (tiers.get(c.id) === 'Strong' || tiers.get(c.id) === 'Good'))
    if (next) {
      soonest = next
      soonestSlot = 'also'
    }
  }
  if (!soonest) {
    soonest = chronological.find((c) => !c.caution) ?? chronological[0]
    soonestSlot = 'workable'
  }

  const nowMin = localMinutesSinceDate(input.now, tonightDate, input.timeZone)
  const tonightStart = Math.max(nowMin, 17 * 60)
  const tonightPool = tuned.filter((c) => c.date === tonightDate && c.endMinute > tonightStart && c.startMinute < WAKING_END)
  const tonight = [...tonightPool].sort((a, b) => b.score - a.score || a.start.getTime() - b.start.getTime())[0]
    ?? tuned.find((c) => c.date === tonightDate && c.end.getTime() > input.now.getTime())

  const picked: Array<{ c: Candidate; slot: Slot }> = []
  const seen = new Set<string>()
  const take = (c: Candidate | undefined, slot: Slot) => {
    if (!c || seen.has(c.id)) return
    seen.add(c.id)
    picked.push({ c, slot })
  }
  take(strongest, 'strongest')
  take(soonest, soonestSlot)
  take(tonight, 'tonight')

  if (picked.length < 3) {
    for (const c of [...tuned].sort((a, b) => b.score - a.score)) {
      if (picked.length >= 4) break
      take(c, 'also')
    }
  }

  const windows = picked.map(({ c, slot }) =>
    toWindow(c, slot, tiers.get(c.id) ?? 'Gentle', input.timeZone, intention, hideStrongest),
  )

  return {
    windows,
    equalHours,
    usedChart: !!input.natalChart,
    tuningNotes,
    candidateCount: tuned.length,
  }
}
