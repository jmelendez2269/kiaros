/**
 * Timing intentions: the task kinds "Find a good time" can score.
 *
 * Each kind carries the four machine tags the scoring spec needs
 * (reports/Ritual timing scoring research.md, "Intention-to-timing map"):
 *   - planets: primary (and optional secondary) planet for hour/day/dignity factors
 *   - polarity: increase (draw in, begin, grow) | decrease (release, clear) | still (rest, reflect)
 *   - matterClass: drives intent-scoped flags (Mercury retrograde, eclipses, void Moon)
 *   - basis: where the planet/polarity assignment comes from, so why-lines can say so
 *
 * v1 deliberately leaves out clusters the research could not source (fertility,
 * grief, justice). `prismariumIntentions` are the canonical Prismarium
 * `intentions.slug` values the correspondence picker matches against; confirm them
 * against the live catalog when the feed lands (Phase 1b).
 *
 * Plan: docs/planning/sky-timing-almanac-plan.md (Phase 0, item 3).
 */

import type { PlanetaryHourRuler } from '@/lib/planetary/planetary-hours'

export type TimingPolarity = 'increase' | 'decrease' | 'still'

/** Matter classes the scoring flags key off. */
export type TimingMatterClass =
  | 'release'
  | 'cleansing'
  | 'beginnings'
  | 'favour'          // asking, career, being seen by people with power
  | 'money'
  | 'love'
  | 'courage'
  | 'communication'   // study, writing, interviews, contracts (Mercury retrograde applies)
  | 'rest'
  | 'creative'
  | 'home'
  | 'health'

/**
 * grimoire: attested in Key of Solomon / Heptameron / Agrippa / Picatrix
 * modern: modern practitioner convention (e.g. protective Mars/Saturn)
 * kairos: Kairos's own convention where no source assigns one
 */
export type TimingBasis = 'grimoire' | 'modern' | 'kairos'

export type TimingIntentionId =
  | 'release'
  | 'cleanse'
  | 'begin'
  | 'ask'
  | 'money'
  | 'love'
  | 'courage'
  | 'study'
  | 'rest'
  | 'creative'
  | 'home'
  | 'health'

export interface TimingIntention {
  id: TimingIntentionId
  /** Chip label, sentence case, finishing "When should I …". */
  label: string
  planets: { primary: PlanetaryHourRuler; secondary?: PlanetaryHourRuler }
  polarity: TimingPolarity
  matterClass: TimingMatterClass
  basis: TimingBasis
  /** Plain note on where traditions disagree; surfaced as a "Traditions differ" reason. */
  conflictNote?: string
  /** Never framed as "Strongest" when the task targets another person's will. */
  ethicsGuard?: 'no-coercion'
  /** True when Planner blocks of this kind open the journal in ritual mode. */
  ritualCapable: boolean
  /** Canonical Prismarium intention slugs for the correspondence picker. */
  prismariumIntentions: string[]
  /** Lower-case keywords for the deterministic title classifier (before any AI fallback). */
  keywords: string[]
}

export const TIMING_INTENTIONS: readonly TimingIntention[] = [
  {
    id: 'release',
    label: 'let go of something',
    planets: { primary: 'Saturn', secondary: 'Mars' },
    polarity: 'decrease',
    matterClass: 'release',
    basis: 'grimoire',
    conflictNote: 'Modern sources split between the waning Moon and the dark Moon for release.',
    ritualCapable: true,
    prismariumIntentions: ['release', 'banishing', 'heartbreak', 'endings'],
    keywords: ['let go', 'release', 'letting go', 'cut cord', 'cord cutting', 'goodbye', 'banish', 'break up', 'end things', 'closure'],
  },
  {
    id: 'cleanse',
    label: 'cleanse or clear out',
    planets: { primary: 'Saturn', secondary: 'Moon' },
    polarity: 'decrease',
    matterClass: 'cleansing',
    basis: 'modern',
    ritualCapable: true,
    prismariumIntentions: ['cleansing', 'purification', 'banishing'],
    keywords: ['cleanse', 'clear out', 'declutter', 'clean', 'purify', 'smoke cleanse', 'tidy', 'spare room', 'sort out'],
  },
  {
    id: 'begin',
    label: 'start something new',
    planets: { primary: 'Moon', secondary: 'Sun' },
    polarity: 'increase',
    matterClass: 'beginnings',
    basis: 'kairos',
    conflictNote:
      'The Key of Solomon forbids beginning at the New Moon itself; modern practice treats the New Moon as the time for beginnings. Kairos favours the first crescent.',
    ritualCapable: true,
    prismariumIntentions: ['new-beginnings', 'success', 'opportunities'],
    keywords: ['start', 'begin', 'launch', 'kick off', 'first day', 'new project', 'new habit', 'open'],
  },
  {
    id: 'ask',
    label: 'ask for something',
    planets: { primary: 'Sun', secondary: 'Jupiter' },
    polarity: 'increase',
    matterClass: 'favour',
    basis: 'grimoire',
    ritualCapable: false,
    prismariumIntentions: ['success', 'career', 'favour', 'opportunities'],
    keywords: ['ask for', 'raise', 'promotion', 'pitch', 'propose', 'apply', 'request', 'negotiate', 'interview'],
  },
  {
    id: 'money',
    label: 'work on money',
    planets: { primary: 'Jupiter', secondary: 'Sun' },
    polarity: 'increase',
    matterClass: 'money',
    basis: 'grimoire',
    conflictNote: 'The grimoires split money between the Sun (gold) and Jupiter (increase).',
    ritualCapable: true,
    prismariumIntentions: ['money', 'prosperity', 'abundance'],
    keywords: ['money', 'budget', 'invoice', 'savings', 'prosperity', 'abundance', 'finances', 'debt', 'pricing'],
  },
  {
    id: 'love',
    label: 'tend love or mend a bond',
    planets: { primary: 'Venus' },
    polarity: 'increase',
    matterClass: 'love',
    basis: 'grimoire',
    conflictNote:
      'The Key of Solomon puts love under fire-sign Moons; modern practice leans to water and Venus signs.',
    ethicsGuard: 'no-coercion',
    ritualCapable: true,
    prismariumIntentions: ['love', 'self-love', 'friendship', 'reconciliation', 'healing'],
    keywords: ['love', 'date', 'romance', 'self-love', 'apologise', 'apologize', 'make up', 'reconcile', 'friendship', 'mend'],
  },
  {
    id: 'courage',
    label: 'find courage',
    planets: { primary: 'Mars', secondary: 'Sun' },
    polarity: 'increase',
    matterClass: 'courage',
    basis: 'modern',
    conflictNote: 'The grimoires give Mars to war and conflict; courage and protection are its modern office.',
    ritualCapable: true,
    prismariumIntentions: ['courage', 'confidence', 'strength', 'protection'],
    keywords: ['courage', 'brave', 'confidence', 'hard conversation', 'confront', 'stand up', 'nerve', 'boundary', 'protect'],
  },
  {
    id: 'study',
    label: 'write, study or speak',
    planets: { primary: 'Mercury' },
    polarity: 'increase',
    matterClass: 'communication',
    basis: 'grimoire',
    ritualCapable: false,
    prismariumIntentions: ['communication', 'wisdom', 'study', 'clarity'],
    keywords: ['write', 'writing', 'study', 'exam', 'email', 'call', 'presentation', 'speech', 'contract', 'sign', 'learn', 'read'],
  },
  {
    id: 'rest',
    label: 'rest and reflect',
    planets: { primary: 'Moon' },
    polarity: 'still',
    matterClass: 'rest',
    basis: 'modern',
    ritualCapable: true,
    prismariumIntentions: ['peace', 'rest', 'sleep', 'intuition'],
    keywords: ['rest', 'nap', 'reflect', 'journal', 'meditate', 'day off', 'sleep', 'recharge', 'plan the week'],
  },
  {
    id: 'creative',
    label: 'make something',
    planets: { primary: 'Venus', secondary: 'Sun' },
    polarity: 'increase',
    matterClass: 'creative',
    basis: 'modern',
    ritualCapable: false,
    prismariumIntentions: ['creativity', 'inspiration', 'beauty'],
    keywords: ['create', 'creative', 'paint', 'draw', 'sketch', 'design', 'compose', 'music', 'craft', 'art'],
  },
  {
    id: 'home',
    label: 'tend the home',
    planets: { primary: 'Moon', secondary: 'Venus' },
    polarity: 'still',
    matterClass: 'home',
    basis: 'modern',
    ritualCapable: true,
    prismariumIntentions: ['home', 'family', 'protection', 'peace'],
    keywords: ['home', 'house', 'garden', 'cook', 'family', 'move in', 'decorate', 'hearth'],
  },
  {
    id: 'health',
    label: 'start a health routine',
    planets: { primary: 'Jupiter', secondary: 'Sun' },
    polarity: 'increase',
    matterClass: 'health',
    basis: 'grimoire',
    conflictNote:
      'The Heptameron gives several days to both healing and sickening, so direction comes from intent: wax to build strength, wane to shrink an ailment.',
    ritualCapable: false,
    prismariumIntentions: ['healing', 'health', 'vitality'],
    keywords: ['health', 'workout', 'gym', 'run', 'diet', 'doctor', 'therapy', 'heal', 'stretch', 'routine', 'yoga'],
  },
]

const BY_ID = new Map<TimingIntentionId, TimingIntention>(TIMING_INTENTIONS.map((i) => [i.id, i]))

export function getTimingIntention(id: TimingIntentionId): TimingIntention {
  const found = BY_ID.get(id)
  if (!found) throw new Error(`Unknown timing intention: ${id}`)
  return found
}

export function isTimingIntentionId(value: string): value is TimingIntentionId {
  return BY_ID.has(value as TimingIntentionId)
}

/**
 * Deterministic fast-path: map a task title to a kind by keyword.
 * Longest matching keyword wins so "hard conversation" beats "conversation".
 * Returns null when nothing matches; the caller then asks the AI classifier or
 * lets the user pick a chip.
 */
function normalizeWords(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9']+/g, ' ').replace(/\s+/g, ' ').trim()
}

export function classifyTaskTitle(title: string): TimingIntentionId | null {
  const text = ` ${normalizeWords(title)} `
  let best: { id: TimingIntentionId; len: number } | null = null
  for (const intention of TIMING_INTENTIONS) {
    for (const raw of intention.keywords) {
      const kw = normalizeWords(raw)
      if (text.includes(` ${kw} `) || text.includes(` ${kw}s `)) {
        if (!best || kw.length > best.len) best = { id: intention.id, len: kw.length }
      }
    }
  }
  return best?.id ?? null
}
