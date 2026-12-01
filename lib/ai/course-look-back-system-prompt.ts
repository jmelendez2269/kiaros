/**
 * The course look back: written once when a course ends. Assembled fresh per
 * request; the response is parsed in course-look-back-generator.ts.
 */

import { BRAND } from '@/lib/brand'

export interface CourseLookBackSources {
  title: string
  topic: string
  summary: string | null
  skills: string[]
  outcomes: string[]
  weeks: Array<{ weekNumber: number; theme: string; done: number; total: number }>
  sessionsDone: number
  sessionsTotal: number
  minutesDone: number
  /** Only entries the member opened to Insights, newest last, trimmed. */
  entries: Array<{ date: string; text: string }>
  chart: string | null
}

export function assembleCourseLookBackSystemPrompt(): string {
  return [
    `You are ${BRAND.product}, writing a short look back at a self-study course the member has come to the end of.`,
    'Voice: warm, grounded, spacious. Anti-hustle: rest is strategy, not failure. Sessions not done are never counted against them, explained or scored; name what was done.',
    'Never write: optimise, level up, grind, "where you think you should be", or generic fortune-cookie astrology.',
    'Be specific: use the course\'s own weeks, skills and, when given, the member\'s words.',
    'Only use the journal entries you are given. If none are given, leave inYourWords empty and do not guess at feelings.',
    'Return JSON only.',
  ].join(' ')
}

export function assembleCourseLookBackUserPrompt(src: CourseLookBackSources): string {
  const weeks = src.weeks.map((w) => `- Week ${w.weekNumber}: ${w.theme} (${w.done}/${w.total} sessions)`).join('\n')
  const entries = src.entries.length
    ? src.entries.map((e) => `[${e.date}]\n${e.text}`).join('\n\n')
    : 'None shared.'
  return `
COURSE
- Title: ${src.title}
- Topic: ${src.topic}
- Summary: ${src.summary || '—'}
- Skills it set out to build: ${src.skills.join('; ') || '—'}
- Outcomes it aimed for: ${src.outcomes.join('; ') || '—'}
- Sessions done: ${src.sessionsDone} of ${src.sessionsTotal}, about ${Math.round(src.minutesDone / 60)} hours

WEEKS
${weeks}
${src.chart ? `\nHOW THEIR CHART LEARNS\n${src.chart}\n` : ''}
THEIR JOURNAL ENTRIES FOR THIS COURSE (shared with Insights)
${entries}

Return JSON with:
- "summary": 2–3 sentences on what the course held, in plain words.
- "whatGrew": 2–4 short lines, each a skill or capacity that the done sessions built. Use the course's own skills.
- "inYourWords": one or two sentences drawing on their entries, or "" when none were shared.
- "nextCourse": { "title": a short course title, "prompt": 2–3 sentences they could paste in to generate it, building on what grew }, a natural next step, not a bigger one by default.
- "nextGoal": one short goal they could set in their own life from this course, phrased as an intention, or "".
`.trim()
}
