/** This week's real sky over one chart, for the first step. Server-side. */
import { HOUSE_LABEL, houseLocator } from '@/lib/blueprint/house-grid'
import { getLunarPhaseLabel, getMoonPhasesForYear } from '@/lib/ephemeris/astronomia-adapter'
import { cycleMeaning } from '@/lib/sky-cycles/copy'
import { addDays, shortDate, signOf } from '@/lib/sky-cycles/detect'
import { buildLongitudeSeries } from '@/lib/sky-cycles/series'
import type { SkyCycle } from '@/lib/sky-cycles/types'
import type { LunarPhase, MoonPhase, NatalChart } from '@/types/blueprint'
import type { WeekSky, WeekTone } from './journey'

const PHASE: Record<MoonPhase, { name: string; tone: WeekTone; meaning: string }> = {
  new: { name: 'New Moon', tone: 'begin', meaning: 'A New Moon is often read as a time for beginnings and quiet intentions.' },
  'first-quarter': { name: 'First Quarter Moon', tone: 'build', meaning: 'The First Quarter is often read as a time to act on what you started.' },
  full: { name: 'Full Moon', tone: 'gather', meaning: 'A Full Moon is often read as a time when things come into view.' },
  'last-quarter': { name: 'Last Quarter Moon', tone: 'release', meaning: 'The Last Quarter is often read as a time to let go and make space.' },
}
const NOW: Record<LunarPhase, { name: string; tone: WeekTone; meaning: string }> = {
  new: PHASE.new, 'first-quarter': PHASE['first-quarter'], full: PHASE.full, 'last-quarter': PHASE['last-quarter'],
  'waxing-crescent': { name: 'Waxing Crescent Moon', tone: 'begin', meaning: 'The growing Moon is often read as a time for small beginnings.' },
  'waxing-gibbous': { name: 'Waxing Gibbous Moon', tone: 'build', meaning: 'The nearly full Moon is often read as a time to tend what is underway.' },
  'waning-gibbous': { name: 'Waning Gibbous Moon', tone: 'gather', meaning: 'After the Full Moon, many people share and gather what they learned.' },
  'waning-crescent': { name: 'Waning Crescent Moon', tone: 'release', meaning: 'The waning Moon is often read as a time to rest and clear space.' },
}

export function weekSky(today: string, chart: NatalChart | null, cycles: SkyCycle[]): WeekSky {
  const end = addDays(today, 6)
  const inWeek = (d: string) => d >= today && d <= end
  const locate = chart ? houseLocator(chart) : null
  const place = (lon: number) => (locate ? `It falls in your ${HOUSE_LABEL[locate.houseOf(lon)]} house${locate.basis === 'solar' ? ' (counted from your Sun)' : ''}.` : '')
  const years = Array.from(new Set([Number(today.slice(0, 4)), Number(end.slice(0, 4))]))
  const moon = years.flatMap((y) => getMoonPhasesForYear(y)).find((e) => inWeek(e.date))
  const { sun, moon: lon } = buildLongitudeSeries(today, today)[0].lons
  const phase = moon ? PHASE[moon.phase] : NOW[getLunarPhaseLabel(sun, lon)]
  const moonTitle = moon ? `${phase.name} in ${moon.sign} on ${shortDate(moon.date)}` : `${phase.name} in ${signOf(lon)} today`

  const active = cycles.filter((c) => c.startDate <= end && c.endDate >= today)
  const eclipse = active.find((c) => c.kind === 'eclipse' && c.keyDates.some(inWeek))
  const personal = active.find((c) => c.kind === 'personal_transit' && c.keyDates.some(inWeek))
  const retro = active.find((c) => c.kind === 'retrograde' && ['Mercury', 'Venus', 'Mars'].includes(c.planet ?? ''))
  const lead = eclipse ?? personal ?? retro
  if (lead) {
    const exact = lead.keyDates.find(inWeek)
    return {
      title: exact && lead.kind !== 'retrograde' ? `${lead.title} on ${shortDate(exact)}` : lead.title,
      detail: `${lead.subtitle}. Also this week: ${moonTitle}.`,
      meaning: cycleMeaning(lead),
      tone: lead.kind === 'retrograde' ? 'review' : lead.kind === 'eclipse' ? 'release' : lead.aspect === 'trine' ? 'build' : phase.tone,
    }
  }
  return { title: moonTitle, detail: place(moon?.longitude ?? lon), meaning: phase.meaning, tone: phase.tone }
}
