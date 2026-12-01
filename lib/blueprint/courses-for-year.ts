/**
 * The member's approved courses that run into a plan year, in the shape the
 * Blueprint prompt reads. Pure, so it is unit-tested.
 */

export interface CourseForPrompt {
  title: string
  topic: string
  from: string
  to: string
  weeklyHours: number
  paused: boolean
}

interface CourseRow {
  title: string
  topic: string
  start_date: string | null
  duration_weeks: number
  weekly_hours: number
  status: string
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function coursesForPlanYear(rows: CourseRow[], planYear: number): CourseForPrompt[] {
  const yearStart = `${planYear}-01-01`
  const yearEnd = `${planYear}-12-31`
  return rows
    .filter((row) => row.start_date && (row.status === 'approved' || row.status === 'paused'))
    .map((row) => ({
      title: row.title,
      topic: row.topic,
      from: row.start_date as string,
      to: addDays(row.start_date as string, Math.max(1, row.duration_weeks) * 7 - 1),
      weeklyHours: Number(row.weekly_hours) || 0,
      paused: row.status === 'paused',
    }))
    .filter((c) => c.to >= yearStart && c.from <= yearEnd)
    .sort((a, b) => a.from.localeCompare(b.from))
    .slice(0, 8)
}

export function coursesToPromptText(courses: CourseForPrompt[]): string | null {
  if (!courses.length) return null
  return courses
    .map((c) => `- "${c.title}" (${c.topic}): ${c.from} to ${c.to}, about ${c.weeklyHours} h a week${c.paused ? ', paused for now' : ''}`)
    .join('\n')
}
