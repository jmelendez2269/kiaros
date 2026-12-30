/** Pure helpers that make guided Self-discovery more personal. */
import { classify, type Theme } from '../insights/pattern-explorer'

import { addDays } from '../reflections/periods'
import type { NatalChart, Planet } from '../../types/blueprint'
import { label, options, validCondition, type Condition, type Observation, type Study, type summarize } from './model'
import { questions } from './suggestions'

export type Mode = 'compare' | 'reflect'
export const conditionId = (c: Condition) => c.condition_type + '|' + c.condition_key

/** Transits of the slower planets to the chart take years to come round again. */
export const isSlow = (c: Condition) =>
  c.condition_type === 'aspect' && ['Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'].includes(c.condition_key.split(':')[0])

const focus: Record<Theme, string> = {
  Creativity: 'my creative life', Work: 'my work', Relationships: 'my relationships',
  Boundaries: 'my boundaries', Energy: 'my energy', Emotions: 'how I feel',
}
export const reflectiveQuestion = (theme: Theme) => `What am I noticing about ${focus[theme]}?`
export const NOTES_FOR_DISCOVERY = 3

export const themeOfQuestion = (title: string): Theme | null =>
  (Object.keys(questions) as Theme[]).find((t) => questions[t] === title || reflectiveQuestion(t) === title) ?? classify(title)[0] ?? null

export function natalDegrees(chart: NatalChart | null | undefined, c: Condition) {
  if (c.condition_type !== 'aspect' || !chart) return null
  const d = chart[c.condition_key.split(':')[2]?.toLowerCase() as Lowercase<Planet>]?.longitude
  return typeof d === 'number' && Number.isFinite(d) ? d : null
}

/** The current or next stretches of this sky, soonest first. */
export function upcoming(matches: (day: string) => boolean, today: string, horizon = 400, max = 2): [string, string][] {
  const runs: [string, string][] = []
  let open: [string, string] | null = null
  for (let i = 0; i <= horizon; i++) {
    const day = addDays(today, i)
    if (matches(day)) {
      if (open) open[1] = day
      else runs.push((open = [day, day]))
    } else {
      open = null
      if (runs.length === max) break
    }
  }
  return runs
}

export type PastEntry = { id: string; day: string; title: string; themes: Theme[] }
export type PastCheckIn = { day: string; energy: number | null; mood: string | null }
export type Past = {
  journal?: { count: number; total: number; otherCount: number; otherTotal: number; examples: { id: string; day: string; title: string }[] }
  checkIns?: { inside: number; outside: number; days: number; otherDays: number; mood?: string }
}

/** What earlier records suggest. Shown apart from answers and never counted as answers. */
export function pastEvidence(matches: (day: string) => boolean, theme: Theme | null, entries: PastEntry[], checkIns: PastCheckIn[], before: string): Past | null {
  const past: Past = {}
  if (theme) {
    const days = new Map<string, PastEntry | null>()
    for (const e of entries) {
      if (e.day >= before) continue
      if (e.themes.includes(theme)) days.set(e.day, e)
      else if (!days.has(e.day)) days.set(e.day, null)
    }
    const all = [...days], inside = all.filter(([d]) => matches(d)), outside = all.filter(([d]) => !matches(d))
    const hits = inside.flatMap(([, e]) => e ?? [])
    if (hits.length)
      past.journal = {
        count: hits.length, total: inside.length, otherCount: outside.filter(([, e]) => e).length, otherTotal: outside.length,
        examples: hits.sort((a, b) => b.day.localeCompare(a.day)).slice(0, 3).map(({ id, day, title }) => ({ id, day, title })),
      }
  }
  const logs = checkIns.filter((c) => c.day < before && c.energy != null)
  const inside = logs.filter((c) => matches(c.day)), outside = logs.filter((c) => !matches(c.day))
  if (inside.length >= 3 && outside.length >= 3) {
    const mean = (r: PastCheckIn[]) => Math.round((r.reduce((n, c) => n + c.energy!, 0) / r.length) * 10) / 10
    const moods = new Map<string, number>()
    for (const c of inside) if (c.mood) moods.set(c.mood, (moods.get(c.mood) ?? 0) + 1)
    const top = [...moods].sort((a, b) => b[1] - a[1])[0]
    past.checkIns = { inside: mean(inside), outside: mean(outside), days: inside.length, otherDays: outside.length, ...(top && top[1] >= 2 ? { mood: top[0] } : {}) }
  }
  return past.journal || past.checkIns ? past : null
}

export type Starter = Condition & { theme: Theme; question: string; reason: string; headline?: string; examples: []; count: 0; total: 0 }
const phaseFor: Record<Theme, string> = {
  Creativity: 'Waxing Crescent', Work: 'First Quarter', Relationships: 'Full',
  Boundaries: 'Last Quarter', Energy: 'Waning Crescent', Emotions: 'Full',
}
const goalQuestion: Record<Theme, string> = {
  Creativity: 'Did I make time to create something today?',
  Work: 'Did I take one step on my work goal today?',
  Relationships: 'Did I reach out to someone I care about today?',
  Boundaries: 'Did I protect time for what matters to me today?',
  Energy: 'Did I look after my energy today?',
  Emotions: 'Did I pause to notice how I felt today?',
}

/** Starter questions from the member's goals and chart. */
export function personalStarters(chart: NatalChart | null, goals: { title: string; area?: string | null }[]): Starter[] {
  const out: Starter[] = []
  const add = (theme: Theme, question: string, condition: Condition, reason: string, headline?: string) => {
    if (validCondition(condition.condition_type, condition.condition_key) && !out.some((s) => s.theme === theme))
      out.push({ ...condition, theme, question, reason, headline, examples: [], count: 0, total: 0 })
  }
  for (const g of goals) {
    const theme = classify(g.title)[0] ?? classify(g.area ?? '')[0] ??
      (/health|body|well/i.test(g.area ?? '') ? 'Energy' : /home|people|social/i.test(g.area ?? '') ? 'Relationships' : /money|financ|learn|study/i.test(g.area ?? '') ? 'Work' : null)
    if (!theme) continue
    const goal = g.title.trim().replace(/[.!?]+$/, '')
    const named = `Did I give time to “${goal}” today?`
    add(theme, named.length <= 120 ? named : goalQuestion[theme], { condition_type: 'lunar_phase', condition_key: phaseFor[theme] },
      `From your goal “${goal}”`, `When do I make time for “${goal}”?`)
    if (out.length === 2) break
  }
  const moon = (sign?: string): Condition => ({ condition_type: 'lunar_sign', condition_key: sign ?? '' })
  // Without a birth time the Moon's sign can be uncertain.
  if (chart?.moon?.sign && !chart.birthTimeUnknown) add('Emotions', 'Did I feel at home in myself today?', moon(chart.moon.sign), `Your Moon was in ${chart.moon.sign} when you were born`)
  if (chart?.venus?.sign) add('Creativity', 'Did I enjoy making or noticing something beautiful today?', moon(chart.venus.sign), `Your Venus was in ${chart.venus.sign} when you were born`)
  if (chart?.mars?.sign) add('Energy', 'Did I feel ready to get going today?', moon(chart.mars.sign), `Your Mars was in ${chart.mars.sign} when you were born`)
  if (chart?.sun?.sign) add('Work', questions.Work, moon(chart.sun.sign), `Your Sun was in ${chart.sun.sign} when you were born`)
  return out
}

export const ownChoices: Condition[] = [
  ...['New', 'First Quarter', 'Full', 'Last Quarter'].map((k) => ({ condition_type: 'lunar_phase' as const, condition_key: k })),
  { condition_type: 'retrograde', condition_key: 'Mercury' },
]
export const ownSigns = options.lunar_sign

/** How far along the three requirements for a comparison are. */
export function progressSteps(study: Study, stats: ReturnType<typeof summarize>) {
  return [
    { name: `Answers during ${label(study)}`, have: Math.min(3, stats.inside.known), need: 3 },
    { name: 'Answers on other days', have: Math.min(3, stats.outside.known), need: 3 },
    { name: 'Separate stretches', have: Math.min(2, stats.windows.length), need: 2 },
  ]
}

export const notesOf = (logs: Observation[]) => logs.filter((o) => o.note.trim()).sort((a, b) => b.day.localeCompare(a.day))
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)
