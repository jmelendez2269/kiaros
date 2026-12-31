import { getTimingIntention, isTimingIntentionId, classifyTaskTitle, type TimingIntention } from '@/lib/timing/intentions'
import { scoreWindows } from '@/lib/timing/score-windows'
import { PAGE } from '@/lib/timing/copy'
import { looksCoercive, looksMedical } from '@/lib/timing/medical'
import type { NatalChart } from '@/types/blueprint'

export interface WindowReason {
  text: string
  tone: 'supports' | 'caution'
}

export interface WindowDay {
  date: string
  when: string
  tier: string
  reasons: WindowReason[]
}

export interface WindowCardData {
  kind: 'windows'
  intentionId: string
  intentionLabel: string
  start: string
  end: string
  days: WindowDay[]
  notes: string[]
  rules: string[]
}

const RULES = [
  'The same timing used by Find a good time: Moon phase, planetary hours and days, retrogrades, eclipses and void Moon periods.',
  'Each window lists what supports it and what calls for care. No scores are shown.',
  PAGE.frame,
]

const MAX_DAYS = 45

function resolveIntention(raw: string): TimingIntention | null {
  const trimmed = raw.trim()
  if (isTimingIntentionId(trimmed)) return getTimingIntention(trimmed)
  const classified = classifyTaskTitle(trimmed)
  return classified ? getTimingIntention(classified) : null
}

function daysBetween(start: string, end: string): number {
  return Math.round((Date.parse(`${end}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / 86_400_000) + 1
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
}

/** Windows for an intention, scored by the same engine as Find a good time. */
export function findIntentionWindows(opts: {
  intention: string
  start: string
  end: string
  now: Date
  lat: number
  lng: number
  timeZone: string
  natalChart: NatalChart | null
}): WindowCardData | { error: string } {
  const intention = resolveIntention(opts.intention)
  if (!intention) {
    return { error: 'Name the intention in a few words, such as start something new, rest, or write.' }
  }
  if (looksMedical(opts.intention)) {
    return { error: `${PAGE.medicalTitle}. ${PAGE.medicalBody}` }
  }
  const end = daysBetween(opts.start, opts.end) > MAX_DAYS ? addDays(opts.start, MAX_DAYS - 1) : opts.end
  const coercive = intention.ethicsGuard === 'no-coercion' && looksCoercive(opts.intention)
  const scored = scoreWindows(
    {
      intentionId: intention.id,
      from: opts.start,
      to: end,
      now: opts.now,
      lat: opts.lat,
      lng: opts.lng,
      timeZone: opts.timeZone,
      natalChart: opts.natalChart,
    },
    coercive,
  )
  const notes: string[] = []
  if (intention.id === 'health') notes.push(PAGE.healthCaveat)
  if (coercive) notes.push(PAGE.coercion)
  if (intention.conflictNote) notes.push(intention.conflictNote)
  if (end !== opts.end) notes.push(`This looks at the first ${MAX_DAYS} days of that stretch.`)
  if (!scored.windows.length) notes.push(PAGE.noWindows)
  return {
    kind: 'windows',
    intentionId: intention.id,
    intentionLabel: intention.label,
    start: opts.start,
    end,
    days: scored.windows.slice(0, 5).map((w) => ({
      date: w.date,
      when: `${w.whenLabel}, ${w.hourLabel}`,
      tier: w.tier,
      reasons: [
        ...w.reasonsFor.map((r) => ({ text: r.text, tone: 'supports' as const })),
        ...w.reasonsAgainst.map((r) => ({ text: r.text, tone: 'caution' as const })),
      ],
    })),
    notes,
    rules: RULES,
  }
}
