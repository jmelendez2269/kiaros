/**
 * The one thing Today points out. The member's own history comes first, then
 * a transit to their chart, then the Moon. Pure, so it is unit-testable.
 */
import { patternHref, timesWritten, type HomePattern, type TransitWritten } from '@/lib/insights/home'
import type { ActiveTransitRow } from './get-active-transits'
import type { ShapeOfToday } from './shape-of-today'
import type { SkyHouses } from './sky-houses'

export interface TodayObservation {
  /** True when it comes from the member's own writing. */
  remembered: boolean
  title: string
  detail: string
  note: string | null
  link: { href: string; label: string } | null
}

const VERB: Record<string, string> = {
  conjunction: 'meets',
  opposition: 'opposes',
  square: 'squares',
  trine: 'trines',
  sextile: 'sextiles',
}

const longDate = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

export function pickObservation(input: {
  transits: ActiveTransitRow[]
  writtenUnderTransits: Record<string, TransitWritten>
  writtenUnderSky: HomePattern[]
  previousMoonEntry: { id: string; title: string | null; entry_date: string } | null
  moonSign: string
  moonPhase: string
  houses: SkyHouses | null
  shape: ShapeOfToday
}): TodayObservation {
  const { transits, previousMoonEntry: entry, moonSign } = input
  const written = (t: ActiveTransitRow) => input.writtenUnderTransits[`${t.planet}:${t.aspect}:${t.natalPlanet}`]
  const name = (t: ActiveTransitRow) => `${t.planet} ${VERB[t.aspect] ?? t.aspect} your ${t.natalPlanet}`

  const known = transits.filter(written).sort((a, b) => written(b).count - written(a).count)[0]
  if (known) {
    return {
      remembered: true,
      title: name(known),
      detail: known.plain,
      note: `A sky you have ${timesWritten(written(known).count)}`,
      link: { href: written(known).href, label: 'See this pattern' },
    }
  }

  if (entry?.title?.trim()) {
    return {
      remembered: true,
      title: `The Moon is back in ${moonSign}`,
      detail: `“${entry.title.trim()}”`,
      note: `From your journal, ${longDate(entry.entry_date)}`,
      link: { href: `/journal?entry=${entry.id}`, label: 'Read entry' },
    }
  }

  const sky = [...input.writtenUnderSky].sort((a, b) => b.entries - a.entries)[0]
  if (sky) {
    return {
      remembered: true,
      title: sky.label,
      detail: 'You have written under this sky before.',
      note: timesWritten(sky.entries).replace(/^w/, 'W'),
      link: { href: patternHref(sky.id), label: 'See this pattern' },
    }
  }

  // The Moon's contacts last hours, so a slower one leads when there is one.
  const closest = transits.find((t) => t.planet !== 'Moon') ?? transits[0]
  if (closest) {
    return { remembered: false, title: name(closest), detail: closest.plain, note: closest.rarityLabel || null, link: null }
  }

  const moon = input.houses?.moon
  const note = input.shape.energy.note
  return {
    remembered: false,
    title: moon ? `The Moon in your ${moon.ordinal} house` : `${input.moonPhase} Moon in ${moonSign}`,
    detail: moon
      ? `Today the Moon moves through ${moonSign}, the part of your chart tied to ${moon.label.toLowerCase().replace('&', 'and')}.`
      : `Astrologers often read this phase as a time to ${note}.`,
    note: moon ? `${input.moonPhase} Moon · ${note}` : null,
    link: null,
  }
}
