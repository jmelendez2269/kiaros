import { categories, classify, type Theme } from '../insights/pattern-explorer'
import type { Sky } from '../connections/discoveries'
import { memoryTitles } from '../insights/memory-titles'
import { validCondition, type Condition } from './model'
import { conditionFor } from './sky'

export const questions: Record<Theme, string> = {
  Creativity: 'Did I spend time making something creative today?',
  Work: 'Did I make progress on a project today?',
  Relationships: 'Did I spend time with someone important to me today?',
  Boundaries: 'Did I say no to something to protect my time today?',
  Energy: 'Did I have enough energy for what I planned today?',
  Emotions: 'Did I notice a shift in my mood today?',
}

export type Suggestion = Condition & {
  pattern: string
  theme: Theme
  question: string
  total: number
  count: number
  examples: { id: string; day: string; title: string }[]
  /** How much more often the theme appears here than on other days (0–1 scale difference). */
  lift?: number
  /** Days until this sky is next overhead; 0 when it is now. */
  wait?: number | null
  worded?: boolean
}
export type Entry = Pick<Sky, 'id' | 'entry_date' | 'lunar_phase' | 'lunar_sign'> & {
  title: string | null
  body: string | null
  mood_tag: string | null
  saved?: string
  savedThemes?: Theme[]
}
type Pattern = { id: string; pattern_type: string; pattern_key: string }

export function journalSuggestions(
  entries: Entry[], patterns: Pattern[], skies: Sky[], today: string,
  studies: (Condition & { title: string })[] = [],
  waitFor?: (c: Condition) => number | null,
) {
  const aspects = new Map(skies.map((s) => [s.id, s.aspects]))
  const rows = entries.filter((e) => e.entry_date <= today).map((e) => ({
    ...e, themes: e.savedThemes ?? classify([e.title, e.body?.slice(0, 320), e.mood_tag].join(' ')),
  })).sort((a, b) => b.entry_date.localeCompare(a.entry_date) || a.id.localeCompare(b.id))
  const ideas: Suggestion[] = []
  const titles = memoryTitles(rows)
  const allDays = new Set(rows.map((e) => e.entry_date)).size
  const themeDays = new Map(categories.map((t) => [t, new Set(rows.filter((e) => e.themes.includes(t)).map((e) => e.entry_date)).size]))
  for (const { id, pattern_type: type, pattern_key: key } of patterns) {
    if (!validCondition(type, key)) continue
    const condition = { condition_type: type as Condition['condition_type'], condition_key: key }
    const retro = type === 'retrograde' ? conditionFor(condition) : undefined
    const matches = rows.filter((e) =>
      type === 'lunar_phase' ? e.lunar_phase === key :
      type === 'lunar_sign' ? e.lunar_sign === key :
      type === 'aspect' ? aspects.get(e.id)?.includes(key) : retro?.(e.entry_date),
    )
    const total = new Set(matches.map((e) => e.entry_date)).size
    if (total < 2) continue
    for (const theme of categories) {
      const question = questions[theme]
      if (studies.some((s) => s.title.trim().toLowerCase() === question.toLowerCase() ||
        (s.condition_type === type && s.condition_key === key && (classify(s.title)[0] ?? (s.title.includes('how I feel') ? 'Emotions' : null)) === theme))) continue
      const days = new Map<string, string>()
      for (const e of matches) {
        if (e.themes.includes(theme) && !days.has(e.entry_date)) days.set(e.entry_date, e.id)
      }
      if (days.size < 2) continue
      const others = allDays - total
      // Smoothed so two lucky days don't outrank a steadier difference.
      const lift = others >= 3 ? (days.size + 1) / (total + 2) - (themeDays.get(theme)! - days.size + 1) / (others + 2) : 0
      ideas.push({
        ...condition, pattern: id, theme, question, total, count: days.size, lift,
        examples: Array.from(days, ([day, id]) => ({ day, id, title: titles.get(id)! })).slice(0, 3),
      })
    }
  }
  // Prefer themes that stand out under this sky for this member, and skies that return soon.
  const waits = new Map<string, number | null>()
  for (const i of ideas) {
    if (!waitFor) break
    if (!waits.has(i.pattern)) waits.set(i.pattern, waitFor(i))
    i.wait = waits.get(i.pattern)
  }
  const soon = (w: number | null | undefined) => (w === undefined ? 0 : w === null ? -2 : w <= 14 ? 1.5 : w <= 45 ? 1 : w <= 120 ? 0 : -1)
  const score = (i: Suggestion) =>
    Math.min(i.count, 4) * 0.75 + i.count / i.total + 6 * (i.lift ?? 0) + soon(i.wait) - Number(i.condition_type === 'aspect') * 0.5
  const chosen: Suggestion[] = []
  for (const idea of ideas.sort((a, b) => score(b) - score(a) || a.pattern.localeCompare(b.pattern))) {
    if (!chosen.some((i) => i.theme === idea.theme)) chosen.push(idea)
    if (chosen.length === 3) break
  }
  return chosen
}
