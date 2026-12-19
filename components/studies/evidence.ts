import type { summarize, Observation } from '../../lib/studies/model'
type Summary = ReturnType<typeof summarize>
export function headline(stats: Summary, closed: boolean) {
  if (stats.direction === 'Keep observing')
    return closed ? 'Too few answers to compare' : 'Still gathering answers'
  if (stats.direction === 'Similar rates') return 'About the same on both kinds of days'
  return stats.delta! > 0
    ? 'You answered “yes” more often on matching days'
    : 'You answered “yes” less often on matching days'
}
export const groups = ['All days', 'Matching days', 'Other days'] as const
export const answers = ['All answers', 'Yes', 'No', 'Unsure'] as const
export function filterLog(
  rows: Observation[],
  group: (typeof groups)[number],
  answer: (typeof answers)[number],
  query: string,
) {
  const text = query.trim().toLowerCase()
  return rows.filter(
    (o) =>
      (group === 'All days' || o.matched === (group === 'Matching days')) &&
      (answer === 'All answers' || o.outcome === answer.toLowerCase()) &&
      (!text || o.note.toLowerCase().includes(text) || o.day.includes(text)),
  )
}
