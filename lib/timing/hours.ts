/**
 * Planetary-hour bands for Find a good time.
 * Reuses computePlanetaryHourBands. When sunrise is undefined, falls back to
 * equal two-hour hours from local midnight (Agrippa: many astrologers already
 * divided day and night equally).
 */

import {
  computePlanetaryHourBands,
  type PlanetaryHourBand,
  type PlanetaryHourRuler,
} from '@/lib/planetary/planetary-hours'
import { DAY_RULER } from '@/lib/almanac/good-for'

const CHALDEAN: PlanetaryHourRuler[] = ['Saturn', 'Jupiter', 'Mars', 'Sun', 'Venus', 'Mercury', 'Moon']

export interface TimingHourBand extends PlanetaryHourBand {
  equalHours: boolean
}

function weekdayOf(dateStr: string): number {
  return new Date(`${dateStr}T00:00:00Z`).getUTCDay()
}

function equalHourBands(date: string): TimingHourBand[] {
  const startIdx = CHALDEAN.indexOf(DAY_RULER[weekdayOf(date)])
  return Array.from({ length: 12 }, (_, i) => {
    const ruler = CHALDEAN[(startIdx + i) % 7]
    return {
      startMinute: i * 120,
      endMinute: (i + 1) * 120,
      ruler,
      energyType: 'reflect' as const,
      isDaytime: i >= 3 && i < 9,
      equalHours: true,
    }
  })
}

export function computeTimingHourBands(input: {
  date: string
  lat: number
  lng: number
  timeZone: string
}): TimingHourBand[] {
  const bands = computePlanetaryHourBands(input)
  if (bands.length) return bands.map((b) => ({ ...b, equalHours: false }))
  return equalHourBands(input.date)
}
