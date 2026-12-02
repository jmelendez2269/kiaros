/**
 * Turns the model's index of a forecast video into moments we store. The
 * model only names timestamps, our event ids and month numbers; every title
 * and date comes from our own sky events here, so nothing it returns is
 * shown to the member as written.
 *
 * Pure functions. Run tests: npx tsx --test lib/forecasts/__tests__/reading.test.ts
 */

import { monthLabel, monthRange, type ForecastSkyEvent } from './sky-events'
import type { TranscriptLine } from './youtube'

export const ZODIAC = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
] as const

/** No reading makes more moments than this. */
export const MAX_MOMENTS = 40

export interface RawReading {
  forSign: string | null
  moments: Array<{ seconds: number; eventId: string | null; month: number | null }>
}

export interface ReadingMoment {
  startSeconds: number
  cycleId: string | null
  month: number | null
  title: string
  periodStart: string
  periodEnd: string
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

export function resolveReading(
  raw: RawReading,
  events: ForecastSkyEvent[],
  lines: TranscriptLine[],
  planYear: number,
): ResolvedReading {
  const byId = new Map(events.map((e) => [e.id, e]))
  const sorted = [...lines].sort((a, b) => a.seconds - b.seconds)
  const lastSecond = sorted[sorted.length - 1]?.seconds ?? 0

  const seen = new Set<string>()
  const moments: ReadingMoment[] = []

  // Earliest first, so a duplicate keeps its first mention.
  for (const m of [...raw.moments].sort((a, b) => a.seconds - b.seconds)) {
    if (m.seconds > lastSecond + 60) continue
    const startSeconds = snapToLine(m.seconds, sorted)
    if (startSeconds === null) continue

    const event = m.eventId ? byId.get(m.eventId) : undefined
    if (event) {
      if (seen.has(`e:${event.id}`)) continue
      seen.add(`e:${event.id}`)
      moments.push({
        startSeconds,
        cycleId: event.id,
        month: null,
        title: event.title,
        periodStart: event.startDate,
        periodEnd: event.endDate,
      })
      continue
    }

    // An unknown event id is dropped rather than guessed; a month stands alone.
    if (m.eventId || m.month === null || !Number.isInteger(m.month) || m.month < 1 || m.month > 12) continue
    if (seen.has(`m:${m.month}`)) continue
    seen.add(`m:${m.month}`)
    const range = monthRange(m.month, planYear)
    moments.push({
      startSeconds,
      cycleId: null,
      month: m.month,
      title: monthLabel(m.month, planYear),
      periodStart: range.start,
      periodEnd: range.end,
    })
  }

  const forSign = ZODIAC.find((s) => s.toLowerCase() === raw.forSign?.trim().toLowerCase()) ?? null
  return { forSign, moments: moments.slice(0, MAX_MOMENTS) }
}
