import { getMoonPhasesForYear } from '@/lib/ephemeris/astronomia-adapter'
import { eclipsesInYear } from '@/lib/blueprint/year-anchors'
import { lonToSign } from '@/lib/ephemeris/astronomia-adapter'
import { getDailyLongitudesForDate } from '@/lib/ephemeris/astronomia-adapter'
import { isRetrogradeOn } from './sky'
import type { Planet } from '@/types/blueprint'

export interface TimelineEvent {
  date: string
  kind: 'moon' | 'eclipse' | 'retrograde-start' | 'retrograde-end' | 'ingress'
  label: string
}

export interface TimelineCardData {
  kind: 'timeline'
  start: string
  end: string
  events: TimelineEvent[]
  calculated: true
}

const SLOW: Planet[] = ['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto']
const RX: Planet[] = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn']

function eachDate(start: string, end: string): string[] {
  const out: string[] = []
  let cursor = start
  while (cursor <= end) {
    out.push(cursor)
    const next = new Date(Date.parse(`${cursor}T12:00:00Z`) + 86400000).toISOString().slice(0, 10)
    cursor = next
    if (out.length > 62) break
  }
  return out
}

function phaseLabel(phase: string): string {
  if (phase === 'new') return 'New Moon'
  if (phase === 'full') return 'Full Moon'
  if (phase === 'first-quarter') return 'First quarter Moon'
  if (phase === 'last-quarter') return 'Last quarter Moon'
  return phase
}

export function skyTimeline(start: string, end: string): TimelineCardData {
  const events: TimelineEvent[] = []
  const years = new Set<number>()
  for (const date of eachDate(start, end)) years.add(Number(date.slice(0, 4)))

  for (const year of years) {
    for (const phase of getMoonPhasesForYear(year)) {
      if (phase.date < start || phase.date > end) continue
      events.push({
        date: phase.date,
        kind: 'moon',
        label: `${phaseLabel(phase.phase)} in ${phase.sign}`,
      })
    }
    for (const eclipse of eclipsesInYear(year)) {
      if (eclipse.date < start || eclipse.date > end) continue
      events.push({
        date: eclipse.date,
        kind: 'eclipse',
        label: `${eclipse.kind === 'solar' ? 'Solar' : 'Lunar'} eclipse in ${eclipse.sign}`,
      })
    }
  }

  const dates = eachDate(start, end)
  for (const planet of RX) {
    for (let i = 1; i < dates.length; i++) {
      const prev = isRetrogradeOn(dates[i - 1], planet)
      const now = isRetrogradeOn(dates[i], planet)
      if (!prev && now) {
        events.push({ date: dates[i], kind: 'retrograde-start', label: `${planet} stations retrograde` })
      }
      if (prev && !now) {
        events.push({ date: dates[i], kind: 'retrograde-end', label: `${planet} stations direct` })
      }
    }
  }

  for (const planet of SLOW) {
    for (let i = 1; i < dates.length; i++) {
      const prevSign = lonToSign(getDailyLongitudesForDate(dates[i - 1])[planet.toLowerCase() as 'jupiter'])
      const nowSign = lonToSign(getDailyLongitudesForDate(dates[i])[planet.toLowerCase() as 'jupiter'])
      if (prevSign !== nowSign) {
        events.push({ date: dates[i], kind: 'ingress', label: `${planet} enters ${nowSign}` })
      }
    }
  }

  events.sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label))
  return { kind: 'timeline', start, end, events: events.slice(0, 24), calculated: true }
}
