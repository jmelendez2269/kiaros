import {
  classifyTaskTitle,
  getTimingIntention,
  isTimingIntentionId,
  type TimingIntention,
  type TimingIntentionId,
} from '@/lib/timing/intentions'
import { getDailyLongitudesForDate, getLunarPhaseLabel } from '@/lib/ephemeris/astronomia-adapter'
import { moonPhaseDirection } from '@/lib/almanac/good-for'
import { eclipseOnDate, isRetrogradeOn, planetaryDayRuler } from './sky'
import type { Planet } from '@/types/blueprint'

export interface WindowReason {
  rule: 'moon-phase' | 'planetary-day' | 'retrograde' | 'eclipse' | 'tradition'
  text: string
  tone: 'supports' | 'caution' | 'note'
}

export interface WindowDay {
  date: string
  reasons: WindowReason[]
  supportCount: number
  cautionCount: number
}

export interface WindowCardData {
  kind: 'windows'
  intentionId: TimingIntentionId
  intentionLabel: string
  start: string
  end: string
  days: WindowDay[]
  rules: string[]
}

const RULES = [
  'Moon phase: waxing favours beginnings and building; waning favours release and clearing; a still intention leans toward rest around the dark and last-quarter Moon.',
  'Planetary day: a day ruled by the intention\'s primary planet is noted as a support.',
  'Retrogrades: Mercury retrograde is a caution for writing, study and contracts. Venus retrograde is a caution for love and making. Mars retrograde is a caution for courage and starts.',
  'Eclipses: a start or an ask within three days of an eclipse is noted as a caution.',
]

function datesBetween(start: string, end: string): string[] {
  const out: string[] = []
  let cursor = start
  while (cursor <= end && out.length < 45) {
    out.push(cursor)
    cursor = new Date(Date.parse(`${cursor}T12:00:00Z`) + 86400000).toISOString().slice(0, 10)
  }
  return out
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
}

function nearEclipse(date: string): string | null {
  for (let d = -3; d <= 3; d++) {
    const hit = eclipseOnDate(addDays(date, d))
    if (hit) return `${hit.kind} eclipse on ${addDays(date, d)}`
  }
  return null
}

function reasonsFor(date: string, intention: TimingIntention): WindowReason[] {
  const lons = getDailyLongitudesForDate(date)
  const phase = getLunarPhaseLabel(lons.sun, lons.moon)
  const direction = moonPhaseDirection(lons.sun, lons.moon)
  const reasons: WindowReason[] = []

  if (intention.polarity === 'increase') {
    if (direction === 'waxing') {
      reasons.push({ rule: 'moon-phase', tone: 'supports', text: `The Moon is waxing (${phase.replace(/-/g, ' ')}), which this intention treats as a building time.` })
    } else if (direction === 'waning') {
      reasons.push({ rule: 'moon-phase', tone: 'caution', text: `The Moon is waning (${phase.replace(/-/g, ' ')}), which this intention treats as a quieter time for starting.` })
    } else if (direction === 'full') {
      reasons.push({ rule: 'moon-phase', tone: 'note', text: 'The Moon is full. Some traditions use this for seeing clearly, less for a first start.' })
    } else {
      reasons.push({ rule: 'moon-phase', tone: 'note', text: 'The Moon is dark. Traditions differ on whether this is a seed time or a pause.' })
    }
  } else if (intention.polarity === 'decrease') {
    if (direction === 'waning' || direction === 'dark') {
      reasons.push({ rule: 'moon-phase', tone: 'supports', text: `The Moon is ${direction === 'dark' ? 'dark' : 'waning'}, which this intention treats as a time for release or clearing.` })
    } else {
      reasons.push({ rule: 'moon-phase', tone: 'caution', text: `The Moon is ${direction}, which this intention treats as less aligned with letting go.` })
    }
  } else {
    if (direction === 'dark' || phase === 'last-quarter' || phase === 'waning-crescent') {
      reasons.push({ rule: 'moon-phase', tone: 'supports', text: `The Moon is ${phase.replace(/-/g, ' ')}, which this intention treats as a restful stretch.` })
    } else {
      reasons.push({ rule: 'moon-phase', tone: 'note', text: `The Moon is ${phase.replace(/-/g, ' ')}. Rest can still belong here; the rule simply notes the phase.` })
    }
  }

  const ruler = planetaryDayRuler(date)
  if (ruler === intention.planets.primary || ruler === intention.planets.secondary) {
    reasons.push({
      rule: 'planetary-day',
      tone: 'supports',
      text: `${date} is a ${ruler} day, and this intention is linked with ${intention.planets.primary}${intention.planets.secondary ? ` and ${intention.planets.secondary}` : ''}.`,
    })
  } else {
    reasons.push({
      rule: 'planetary-day',
      tone: 'note',
      text: `${date} is a ${ruler} day. The intention's primary planet is ${intention.planets.primary}.`,
    })
  }

  const cautionRx: Array<{ planet: Planet; classes: TimingIntention['matterClass'][] }> = [
    { planet: 'Mercury', classes: ['communication', 'favour'] },
    { planet: 'Venus', classes: ['love', 'creative'] },
    { planet: 'Mars', classes: ['courage', 'beginnings'] },
  ]
  for (const row of cautionRx) {
    if (row.classes.includes(intention.matterClass) && isRetrogradeOn(date, row.planet)) {
      reasons.push({
        rule: 'retrograde',
        tone: 'caution',
        text: `${row.planet} is retrograde on this date, which these rules treat as a caution for this kind of intention.`,
      })
    }
  }

  const eclipse = nearEclipse(date)
  if (eclipse && (intention.matterClass === 'beginnings' || intention.matterClass === 'favour')) {
    reasons.push({
      rule: 'eclipse',
      tone: 'caution',
      text: `This date sits near a ${eclipse}. The rules note that for starts and asks.`,
    })
  }

  if (intention.conflictNote) {
    reasons.push({ rule: 'tradition', tone: 'note', text: intention.conflictNote })
  }

  return reasons
}

export function resolveIntention(raw: string): TimingIntention | null {
  const trimmed = raw.trim()
  if (isTimingIntentionId(trimmed)) return getTimingIntention(trimmed)
  const classified = classifyTaskTitle(trimmed)
  return classified ? getTimingIntention(classified) : null
}

export function findIntentionWindows(opts: {
  intention: string
  start: string
  end: string
}): WindowCardData | { error: string } {
  const intention = resolveIntention(opts.intention)
  if (!intention) {
    return { error: 'Name the intention in a few words, such as start something new, rest, or write.' }
  }
  const days = datesBetween(opts.start, opts.end).map((date) => {
    const reasons = reasonsFor(date, intention)
    return {
      date,
      reasons,
      supportCount: reasons.filter((r) => r.tone === 'supports').length,
      cautionCount: reasons.filter((r) => r.tone === 'caution').length,
    }
  })
  days.sort((a, b) => b.supportCount - a.supportCount || a.cautionCount - b.cautionCount || a.date.localeCompare(b.date))
  return {
    kind: 'windows',
    intentionId: intention.id,
    intentionLabel: intention.label,
    start: opts.start,
    end: opts.end,
    days: days.slice(0, 5),
    rules: RULES,
  }
}
