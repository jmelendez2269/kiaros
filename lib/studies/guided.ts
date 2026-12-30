import { label, summarize, type Study, type Observation } from './model'
import type { Suggestion } from './suggestions'
import { finding } from './maturity'
import type { TopicBrief } from '../forecasts/topics'

export const researchPath = '/insights/research'
export const guidedTabs = ['For you', 'Following', 'Discoveries', 'Advanced'] as const
export type GuidedTab = typeof guidedTabs[number]

export function researchTab(params: {
  section?: string; advanced?: string; view?: string; study?: string; new?: string
}, initial: boolean): GuidedTab {
  if (initial || params.advanced === '1' || params.study || params.view || params.new === '1') return 'Advanced'
  if (params.section === 'following') return 'Following'
  if (params.section === 'discoveries') return 'Discoveries'
  return 'For you'
}

export type GuidedIdea = Omit<Suggestion, 'pattern'> & { pattern?: string; forecast?: TopicBrief }
const starters: GuidedIdea[] = [
  { theme: 'Creativity', question: 'Did I spend time making something creative today?', condition_type: 'lunar_sign', condition_key: 'Pisces', examples: [], count: 0, total: 0 },
  { theme: 'Energy', question: 'Did I wake up feeling rested today?', condition_type: 'lunar_phase', condition_key: 'Full', examples: [], count: 0, total: 0 },
  { theme: 'Boundaries', question: 'Did I protect time for myself today?', condition_type: 'lunar_sign', condition_key: 'Taurus', examples: [], count: 0, total: 0 },
]
export function guidedIdeas(suggestions: Suggestion[], studies: Study[]) {
  const ideas: GuidedIdea[] = [...suggestions]
  for (const s of starters) {
    if (ideas.length >= 3) break
    if (!ideas.some((i) => i.theme === s.theme) &&
      !studies.some((i) => i.title.trim().toLowerCase() === s.question.toLowerCase())) ideas.push(s)
  }
  return ideas
}

const curiosity = {
  Creativity: 'Do I make more time for creativity',
  Energy: 'Do I feel more rested',
  Boundaries: 'Do I protect my time more often',
  Work: 'Do I make more progress on projects',
  Relationships: 'Do I spend more time with people I care about',
  Emotions: 'Do I notice more shifts in my mood',
}
export function headline(s: GuidedIdea) {
  const when = s.condition_type === 'lunar_sign' ? 'when the Moon is in ' + s.condition_key
    : s.condition_type === 'lunar_phase' ? 'during the ' + label(s)
    : s.condition_type === 'aspect' ? 'during this transit' : 'during ' + label(s)
  const question = s.theme === 'Energy' && s.pattern ? 'Do I have enough energy more often' : curiosity[s.theme]
  return question + ' ' + when + '?'
}

export function guidedStart(idea: GuidedIdea, today: string) {
  return {
    op: 'start', title: idea.question, type: idea.condition_type, key: idea.condition_key,
    direction: 'unknown', metric: 'binary', threshold: null, start: today, pattern: idea.pattern, forecast: idea.forecast?.id,
  } as const
}

export function guidedProgress(study: Study, logs: Observation[], dates: string[], today: string, blind: boolean) {
  const answer = logs.find((o) => o.day === today)
  const due = !study.finished && study.started <= today && !answer
  const hidden = blind && due
  const stats = summarize(study, logs, today, dates)
  const result = !hidden && stats.direction !== 'Keep observing' ? finding(study, logs, today, dates) : null
  return { answer, due, hidden, stats, result, discovery: !hidden && !!(result || study.conclusion) }
}

/** Extra, server-prepared context for the guided tabs. */
export type GuidedExtras = { fromForecast?: GuidedIdea }
