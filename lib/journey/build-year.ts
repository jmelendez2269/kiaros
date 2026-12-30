/**
 * Builds the year ring from the same sources as the look-ahead page and the
 * Blueprint's year by house. Houses always come from the house grid, so the
 * journey and the Blueprint agree. Server-side only: it reads ephemeris tables.
 */
import { allAreaDefinitions } from '@/lib/areas'
import { areaHouseCells, houseGridForYear, houseLocator, spanWords, type HouseCell, type HouseGridGoal, type SlowPlanet } from '@/lib/blueprint/house-grid'
import { chartEclipses, eclipsesInYear, type NatalTouch } from '@/lib/blueprint/year-anchors'
import { buildYearSky, cyclesInYear, ordinal, PLANET_GLYPH, yearPosition } from '@/lib/look-ahead/sky'
import { cycleMeaning, cycleTheme } from '@/lib/sky-cycles/copy'
import { addDays, dateRange, shortDate } from '@/lib/sky-cycles/detect'
import { buildLongitudeSeries } from '@/lib/sky-cycles/series'
import type { SkyCycle } from '@/lib/sky-cycles/types'
import type { NatalChart } from '@/types/blueprint'
import type { JourneyEvent, JourneyFocus, JourneyYear } from './year'

const SLOW_LEAD: Record<SlowPlanet, string> = {
  Jupiter: 'Jupiter is often read as widening what it passes through: room to grow, learn and say yes.',
  Saturn: 'Saturn is often read as asking for structure: steady commitments, honest limits and slower, sturdier building.',
  Uranus: 'Uranus is often read as loosening things: change, freedom and the unexpected.',
  Neptune: 'Neptune is often read as softening edges: intuition and imagination, with boundaries that need care.',
  Pluto: 'Pluto is often read as slow, deep change, and letting go of what has run its course.',
}

const HOUSE_WORD: Record<number, string> = {
  1: 'Presence', 2: 'Steadiness', 3: 'Curiosity', 4: 'Roots', 5: 'Delight', 6: 'Rhythm',
  7: 'Togetherness', 8: 'Trust', 9: 'Horizon', 10: 'Purpose', 11: 'Belonging', 12: 'Stillness',
}
const HOUSE_VISION: Record<number, string> = {
  1: 'I want to feel more at home in myself and my body.',
  2: 'I want a steadier, kinder relationship with money and what I value.',
  3: 'I want more curiosity and conversation in my everyday life.',
  4: 'I want my home and family life to feel grounding.',
  5: 'I want to make more room for creativity and joy.',
  6: 'I want daily rhythms that look after my work and my wellbeing.',
  7: 'I want closer, more mutual partnerships.',
  8: 'I want more trust and honesty in what I share with others.',
  9: 'I want to follow what gives my life meaning, through study or travel.',
  10: 'I want my work to reflect what I care about.',
  11: 'I want to feel held by friendship and community.',
  12: 'I want to give myself real rest and space to let go.',
}
const HOUSE_RELEASE: Record<number, string> = {
  1: 'An old picture of who I have to be.', 2: 'Worry about never having enough.', 3: 'Noise that crowds out my own thoughts.',
  4: 'Family patterns I have outgrown.', 5: 'The pressure to make everything useful.', 6: 'Routines that drain me.',
  7: 'Carrying more than my share in a relationship.', 8: 'Holding on to what is already over.', 9: 'Beliefs that no longer fit.',
  10: 'Measuring my worth by my work.', 11: 'Obligations that have replaced real friendship.', 12: 'Guilt about resting.',
}

const FAST = ['Mercury', 'Venus', 'Mars'] as const
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function isChart(value: unknown): value is NatalChart {
  if (!value || typeof value !== 'object') return false
  const chart = value as Partial<NatalChart>
  return typeof chart.sun?.longitude === 'number' && typeof chart.moon?.longitude === 'number'
}

const goalsOf = (cell: HouseCell | undefined) => Array.from(new Set((cell?.areas ?? []).flatMap((a) => a.goals)))

function touchLine(touches: NatalTouch[]): string {
  const t = touches[0]
  return t ? ` It falls ${t.aspect === 'conjunction' ? 'on' : 'opposite'} your natal ${t.point}.` : ''
}

export function buildJourneyYear(input: {
  year: number
  chart: NatalChart | null
  birthDate: string | null
  collective: SkyCycle[]
  personal: SkyCycle[]
  goals: HouseGridGoal[]
}): JourneyYear {
  const { year, chart } = input
  const first = `${year}-01-01`
  const grid = chart ? houseGridForYear({ chart, birthDate: input.birthDate, year, goals: input.goals }) : null
  const locate = chart ? houseLocator(chart) : null
  const cell = (house: number | null | undefined) => grid?.cells.find((c) => c.house === house)
  const where = (c: HouseCell | undefined) => ({
    life: c?.label ?? null,
    house: c ? `Your ${ordinal(c.house)} ${grid?.basis === 'solar' ? 'solar house' : 'house'}` : null,
    goals: goalsOf(c),
  })
  const span = (start: string, end: string) => ({ from: yearPosition(start, year), to: yearPosition(addDays(end, 1), year) })
  const events: JourneyEvent[] = []

  const eclipses: Array<ReturnType<typeof eclipsesInYear>[number] & { touches?: NatalTouch[] }> = chart ? chartEclipses(year, chart) : eclipsesInYear(year)
  for (const e of eclipses) {
    const at = yearPosition(e.date, year)
    events.push({
      id: `eclipse:${e.date}`, kind: 'eclipse', glyph: e.kind === 'solar' ? '●' : '◐',
      title: `${e.faint ? 'Faint' : cap(e.type)} ${e.kind} eclipse in ${e.sign}`,
      when: shortDate(e.date), start: e.date, from: at, to: at,
      ...where(locate ? cell(locate.houseOf(e.longitude)) : undefined),
      meaning: (e.faint
        ? 'A faint eclipse, something to notice lightly.'
        : 'Eclipses are often read as turning points, when things begin or wrap up faster than usual. Many people keep plans light and notice what shifts.') + touchLine(e.touches ?? []),
    })
  }

  const collective = cyclesInYear(input.collective, year)
  for (const c of collective) {
    const planet = FAST.find((p) => p === c.planet)
    if (c.kind !== 'retrograde' || !planet) continue
    const lon = locate ? buildLongitudeSeries(c.startDate, c.startDate)[0].lons[planet.toLowerCase() as 'mercury'] : null
    events.push({
      id: c.id, kind: 'retrograde', glyph: PLANET_GLYPH[planet], title: c.sign ? `${c.title} in ${c.sign}` : c.title,
      when: dateRange(c.startDate, c.endDate), start: c.startDate, ...span(c.startDate, c.endDate),
      ...where(locate && lon !== null ? cell(locate.houseOf(lon)) : undefined),
      meaning: cycleMeaning(c),
    })
  }

  if (grid) {
    for (const c of grid.cells) {
      for (const p of c.passages) {
        // Jupiter and Saturn shape a year; the outer planets stay for many, so only their arrivals are marked.
        const arrives = p.spans.some((s) => s.from > first)
        if (p.planet !== 'Jupiter' && p.planet !== 'Saturn' && !arrives) continue
        for (const s of p.spans) {
          events.push({
            id: `slow:${p.planet}:${c.house}:${s.from}`, kind: 'slow', glyph: PLANET_GLYPH[p.planet],
            title: `${p.planet} in ${c.label}`, when: cap(spanWords([s], year)), start: s.from, ...span(s.from, s.to),
            ...where(c), meaning: SLOW_LEAD[p.planet],
          })
        }
      }
    }
  } else {
    for (const c of collective) {
      if (c.kind !== 'ingress' || c.startDate < first) continue
      const at = yearPosition(c.startDate, year)
      events.push({
        id: c.id, kind: 'slow', glyph: PLANET_GLYPH[c.planet ?? ''] ?? '✦', title: c.title, when: shortDate(c.startDate),
        start: c.startDate, from: at, to: at, ...where(undefined), meaning: cycleMeaning(c),
      })
    }
  }

  // The strongest personal transits, chosen the way the look-ahead page chooses them.
  const sky = buildYearSky({ year, collective: input.collective, personal: input.personal, chart, goals: input.goals })
  for (const m of sky.meetings) {
    const c = input.personal.find((p) => p.id === m.id)
    if (!c) continue
    const natal = c.natalPoint === 'Sun' ? chart?.sun.longitude : c.natalPoint === 'Moon' ? chart?.moon.longitude : undefined
    events.push({
      id: c.id, kind: 'personal', glyph: PLANET_GLYPH[c.planet ?? ''] ?? '✦', title: c.title,
      when: dateRange(c.startDate, c.endDate), start: c.startDate, ...span(c.startDate, c.endDate),
      ...where(locate && natal !== undefined ? cell(locate.houseOf(natal)) : undefined),
      life: cycleTheme(c), meaning: cycleMeaning(c),
    })
  }
  events.sort((a, b) => a.from - b.from || a.id.localeCompare(b.id))

  const lit = (grid?.cells ?? []).filter((c) => c.score > 0).sort((a, b) => b.score - a.score)
  const focus: JourneyFocus[] = lit.slice(0, 3).map((c) => ({
    house: c.house, label: c.label, topic: c.topic, reasons: c.reasons.slice(0, 3), lead: c.lead, goals: goalsOf(c),
    word: HOUSE_WORD[c.house], vision: HOUSE_VISION[c.house],
    release: c.eclipses.some((e) => !e.faint) || c.passages.some((p) => p.planet === 'Saturn' || p.planet === 'Pluto') ? HOUSE_RELEASE[c.house] : null,
  }))

  const areas = grid
    ? allAreaDefinitions().map((a) => {
        const cells = areaHouseCells(grid, a.name)
        const best = (cells[0]?.score ?? 0) > 0 ? cells[0] : [...cells].sort((x, y) => y.score - x.score)[0]
        return { slug: a.slug, name: a.name, summary: a.summary, timing: best?.reasons[0] ?? 'A quiet year in the sky', lead: best?.lead ?? '' }
      })
    : []

  const count = eclipses.filter((e) => !e.faint).length
  const reading = [
    ...focus.slice(0, 2).map((f) => f.lead.replace('Your profection year points here, so', 'In your profection year,')),
    ...(focus.length ? [] : events.filter((e) => e.kind !== 'retrograde').slice(0, 1).map((e) => `${e.title}, ${e.when}. ${e.meaning}`)),
    count ? `${count} ${count === 1 ? 'eclipse' : 'eclipses'} marked ${year}'s turning points in the sky.` : '',
  ].filter(Boolean).join(' ')

  return { year, basis: grid?.basis ?? 'none', events, focus, areas, reading, glimpse: false }
}
