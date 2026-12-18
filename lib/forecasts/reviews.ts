import { addDays } from '../reflections/periods'
export const outcomes = ['strong', 'partial', 'different', 'none', 'early'] as const
export type Outcome = (typeof outcomes)[number]
export const verdict: Record<Outcome, string> = {
  strong: 'Resonated strongly',
  partial: 'Partially resonated',
  different: 'Unfolded differently',
  none: 'Didn’t resonate',
  early: 'Too early to tell',
}
export type Review = {
  id: string
  created_at: string
  reviewed_on: string | null
  reflection: string
  outcome: Outcome | null
}
export type Reviewable = {
  starts: string
  ends: string
  revisit: string | null
  reviewed_on?: string | null
  outcome?: Outcome | null
}
export function nextReview(s: Reviewable) {
  if (s.revisit && (!s.reviewed_on || s.revisit > s.reviewed_on)) return s.revisit
  if (s.reviewed_on && s.outcome === 'early') return addDays(s.reviewed_on, 7)
  if (s.reviewed_on && s.reviewed_on >= s.ends) return null
  return addDays(s.ends, 1)
}
export function reviewState(s: Reviewable, today: string) {
  const due = nextReview(s)
  if (!due) return 'Reviewed'
  if (due < today) return 'Overdue'
  if (due === today) return 'Due today'
  if (s.starts > today) return 'Upcoming'
  if (s.ends < today || s.outcome === 'early') return 'Scheduled'
  return 'Active'
}
export function agenda<T extends Reviewable>(rows: T[], today: string) {
  const due = rows
    .filter((s) => (nextReview(s) ?? '9999-12-31') <= today)
    .sort((a, b) => nextReview(a)!.localeCompare(nextReview(b)!))
  const active = rows
    .filter((s) => s.starts <= today && s.ends >= today && !due.includes(s))
    .sort((a, b) => a.ends.localeCompare(b.ends))
  const upcoming = rows
    .filter((s) => s.starts > today && !due.includes(s))
    .sort((a, b) => a.starts.localeCompare(b.starts))
  return { due, active, upcoming }
}
