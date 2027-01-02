/**
 * The shared picture of a member's forecasts and Self-discovery that look
 * backs and Stelloquy may use. Pure. Private notes, conclusions and forecast
 * reflections have no field here on purpose.
 */
import { verdict, type Outcome } from '../forecasts/reviews'
import type { TopicBrief } from '../forecasts/topics'
import { label, type Study } from '../studies/model'

export type ContextTopic = TopicBrief & { outcome?: Outcome | null }
export type Answer = { study_id: string; day: string; outcome: 'yes' | 'no' | 'unsure'; matched: boolean }
export type StudyProgress = {
  id: string; question: string; sky: string; started: string; finished: string | null
  condition_type: string; condition_key: string; reflect: boolean; shared: boolean
  answers: number; inside: { yes: number; known: number }; outside: { yes: number; known: number }
}
export type SharedContext = { topics: ContextTopic[]; studies: StudyProgress[] }

export const wholeYear = (t: { period_start: string; period_end: string }) =>
  t.period_start.endsWith('-01-01') && t.period_end === t.period_start.slice(0, 4) + '-12-31'

/** Counts only answers inside [from, to]. */
export function studyProgress(s: Study, answers: Answer[], from = '0000', to = '9999'): StudyProgress {
  const mine = answers.filter((a) => a.study_id === s.id && a.day >= from && a.day <= to)
  const group = (m: boolean) => {
    const g = mine.filter((a) => a.matched === m && a.outcome !== 'unsure')
    return { yes: g.filter((a) => a.outcome === 'yes').length, known: g.length }
  }
  return {
    id: s.id, question: s.title, sky: label(s), started: s.started, finished: s.finished,
    condition_type: s.condition_type, condition_key: s.condition_key, reflect: s.mode === 'reflect', shared: s.shared === true,
    answers: mine.length, inside: group(true), outside: group(false),
  }
}

export function progressLine(p: StudyProgress) {
  if (p.reflect) return `${p.answers} ${p.answers === 1 ? 'note' : 'notes'} gathered`
  if (!p.inside.known && !p.outside.known) return `${p.answers} ${p.answers === 1 ? 'answer' : 'answers'}`
  return `Yes on ${p.inside.yes} of ${p.inside.known} days during ${p.sky}, ${p.outside.yes} of ${p.outside.known} on other days`
}

/** Topics dated inside a window, reviewed ones first. Year-long themes only when reviewed. */
export function topicsIn(topics: ContextTopic[], from: string, to: string, max = 4) {
  return topics
    .filter((t) => t.period_start <= to && t.period_end >= from && (!wholeYear(t) || t.outcome))
    .sort((a, b) => Number(!!b.outcome) - Number(!!a.outcome) || a.period_start.localeCompare(b.period_start))
    .slice(0, max)
}

/** Applies the member's choices before anything reaches a model. */
export function allowedContext(ctx: SharedContext, includeForecasts: boolean): SharedContext {
  return { topics: includeForecasts ? ctx.topics : [], studies: ctx.studies.filter((s) => s.shared) }
}

export const topicLine = (t: ContextTopic) =>
  `${t.astrologer} (astrologer), ${t.period_start} to ${t.period_end}: "${t.title}"${t.take ? `. Their words: ${t.take}` : ''}${t.outcome ? ` [The member later marked this: ${verdict[t.outcome]}]` : ''}`
export const studyLine = (p: StudyProgress) =>
  `"${p.question}" (following ${p.sky} since ${p.started}${p.finished ? `, closed ${p.finished}` : ''}): ${progressLine(p)}`

export function contextBlock(ctx: SharedContext | undefined) {
  if (!ctx) return ''
  const parts: string[] = []
  if (ctx.topics.length) parts.push('Forecast topics from astrologers the member follows (the astrologers\' views, not the member\'s experience):\n' + ctx.topics.map((t) => '  - ' + topicLine(t)).join('\n'))
  if (ctx.studies.length) parts.push('Self-discovery questions the member is following and chose to share:\n' + ctx.studies.map((s) => '  - ' + studyLine(s)).join('\n'))
  return parts.join('\n\n')
}
