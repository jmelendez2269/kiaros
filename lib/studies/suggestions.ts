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
}
type Entry = Pick<Sky, 'id' | 'entry_date' | 'lunar_phase' | 'lunar_sign'> & {
  title: string | null
  body: string | null
  mood_tag: string | null
}
type Pattern = { id: string; pattern_type: string; pattern_key: string }

export function journalSuggestions(
  entries: Entry[], patterns: Pattern[], skies: Sky[], today: string,
  studies: (Condition & { title: string })[] = [],
) {
  const aspects = new Map(skies.map((s) => [s.id, s.aspects]))
  const rows = entries.filter((e) => e.entry_date <= today).map((e) => ({
    ...e, themes: classify([e.title, e.body?.slice(0, 320), e.mood_tag].join(' ')),
  })).sort((a, b) => b.entry_date.localeCompare(a.entry_date) || a.id.localeCompare(b.id))
  const ideas: Suggestion[] = []
  const titles = memoryTitles(rows)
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
      if (studies.some((s) => s.title.trim().toLowerCase() === question.toLowerCase())) continue
      const days = new Map<string, string>()
      for (const e of matches) {
        if (e.themes.includes(theme) && !days.has(e.entry_date)) days.set(e.entry_date, e.id)
      }
      if (days.size < 2) continue
      ideas.push({
        ...condition, pattern: id, theme, question, total, count: days.size,
        examples: Array.from(days, ([day, id]) => ({ day, id, title: titles.get(id)! })).slice(0, 3),
      })
    }
  }
  // Prefer several supporting dates and familiar sky cycles over very long natal transits.
  const score = (i: Suggestion) => Math.min(i.count, 3) + i.count / i.total - Number(i.condition_type === 'aspect')
  const chosen: Suggestion[] = []
  for (const idea of ideas.sort((a, b) => score(b) - score(a) || a.pattern.localeCompare(b.pattern))) {
    if (!chosen.some((i) => i.theme === idea.theme)) chosen.push(idea)
    if (chosen.length === 3) break
  }
  return chosen
}
