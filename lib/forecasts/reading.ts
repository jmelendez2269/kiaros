/**
 * Turns the model's reading of a forecast video into moments we store: the
 * creator's own topics, each with where it starts, a short title in their
 * framing, a short passage in their own words, and dates. Dates come from what they
 * said, checked against the year, or from the sky event the topic is about,
 * which also gives the member's own chart line. Timestamps are snapped to
 * real transcript lines.
 *
 * Pure functions. Run tests: npx tsx --test lib/forecasts/__tests__/reading.test.ts
 */

import type { ForecastSkyEvent } from './sky-events'
import type { TranscriptLine } from './youtube'
import type { Theme } from '../insights/pattern-explorer'
import { themeOf } from './topics'

export const ZODIAC = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
] as const

/** No reading makes more moments than this. */
export const MAX_MOMENTS = 40
export const MAX_TITLE_CHARS = 90
/** Under the column's 1200; the prompt asks for at most 80 words in the creator's own words. */
export const MAX_TAKE_CHARS = 900

export interface RawReading {
  forSign: string | null
  moments: Array<{
    seconds: number
    title: string
    take: string | null
    eventId: string | null
    startDate: string | null
    endDate: string | null
    theme?: string | null
    /** The sign this one topic is addressed to, in a video covering several. */
    sign?: string | null
  }>
}

export interface ReadingOptions {
  /** The stretch a weekly or monthly forecast covers. */
  span?: { starts: string; ends: string } | null
  /** False for plain text: `seconds` is then only a position. */
  timed?: boolean
  /** The member's sign, used when a video addresses several signs. */
  memberSign?: string | null
  /** Always attach a life theme. */
  themes?: boolean
}

export interface ReadingMoment {
  startSeconds: number
  cycleId: string | null
  title: string
  take: string | null
  periodStart: string
  periodEnd: string
  theme?: Theme | null
  forSign?: string | null
}

export interface ResolvedReading {
  forSign: (typeof ZODIAC)[number] | null
  moments: ReadingMoment[]
}

/** The transcript line at or just before `seconds`, so every jump lands on a real line. */
function snapToLine(seconds: number, lines: TranscriptLine[]): number | null {
  if (lines.length === 0 || !Number.isFinite(seconds) || seconds < 0) return null
  let best: number | null = null
  for (const line of lines) {
    if (line.seconds <= seconds) best = line.seconds
    else break
  }
  return best ?? lines[0]!.seconds
}

function validDay(value: string | null, year: number, span?: ReadingOptions['span']): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  if (span ? value < span.starts || value > span.ends : value.slice(0, 4) !== String(year)) return null
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : value
}

function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max - 1)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20))}…`
}

/** Whether a moment covers the whole year (a theme the astrologer gave no timing for). */
export function isWholeYear(periodStart: string, periodEnd: string): boolean {
  const year = periodStart.slice(0, 4)
  return periodStart === `${year}-01-01` && periodEnd === `${year}-12-31`
}

export function resolveReading(
  raw: RawReading,
  events: ForecastSkyEvent[],
  lines: TranscriptLine[],
  planYear: number,
  options: ReadingOptions = {},
): ResolvedReading {
  const { span, timed = true, memberSign = null, themes = false } = options
  const signOf = (v: string | null | undefined) => ZODIAC.find((s) => s.toLowerCase() === v?.trim().toLowerCase()) ?? null
  const addressed = new Set(raw.moments.map((m) => signOf(m.sign)).filter(Boolean))
  // Several signs in one video: keep the general parts and the member's own.
  const several = addressed.size > 0
  const keepSign = several && memberSign ? signOf(memberSign) : null
  const byId = new Map(events.map((e) => [e.id, e]))
  const sorted = [...lines].sort((a, b) => a.seconds - b.seconds)
  const lastSecond = sorted[sorted.length - 1]?.seconds ?? 0

  const seen = new Set<string>()
  const moments: ReadingMoment[] = []

  for (const m of [...raw.moments].sort((a, b) => a.seconds - b.seconds)) {
    const sign = signOf(m.sign)
    if (keepSign && sign && sign !== keepSign) continue
    if (timed && m.seconds > lastSecond + 60) continue
    const startSeconds = timed ? snapToLine(m.seconds, sorted) : 0
    if (startSeconds === null) continue

    // An id we don't know is ignored, not guessed at; the topic still stands.
    const event = m.eventId ? byId.get(m.eventId) : undefined
    const title = clip(m.title ?? '', MAX_TITLE_CHARS) || event?.title || ''
    if (!title) continue

    const key = title.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)

    const saidStart = validDay(m.startDate, planYear, span)
    const saidEnd = validDay(m.endDate, planYear, span)
    let periodStart: string
    let periodEnd: string
    if (saidStart) {
      periodStart = saidStart
      periodEnd = saidEnd && saidEnd >= saidStart ? saidEnd : saidStart
    } else if (span) {
      const inside = event && event.startDate <= span.ends && event.endDate >= span.starts
      periodStart = inside && event.startDate > span.starts ? event.startDate : span.starts
      periodEnd = inside && event.endDate < span.ends ? event.endDate : span.ends
    } else if (event) {
      periodStart = event.startDate
      periodEnd = event.endDate
    } else {
      periodStart = `${planYear}-01-01`
      periodEnd = `${planYear}-12-31`
    }

    const take = m.take ? clip(m.take, MAX_TAKE_CHARS) : ''
    moments.push({
      startSeconds,
      cycleId: event?.id ?? null,
      title,
      take: take || null,
      periodStart,
      periodEnd,
      ...(themes ? { theme: themeOf({ theme: m.theme, title, take }) } : {}),
      ...(keepSign && sign ? { forSign: sign } : {}),
    })
  }

  const forSign = ZODIAC.find((s) => s.toLowerCase() === raw.forSign?.trim().toLowerCase()) ?? null
  return { forSign: several ? keepSign : forSign, moments: moments.slice(0, MAX_MOMENTS) }
}
