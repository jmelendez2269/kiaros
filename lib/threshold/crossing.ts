/** The shape of the year crossing: its steps, its saved draft and the suggestions it offers. Pure. */
import { isJourneyData, oneOf, text, type JourneyData } from '@/lib/journey/progress'
import type { JourneyYear } from '@/lib/journey/year'
import { isGoalChoice, MAX_RESHAPED_TITLE, type GoalChoice, type ReviewGoal } from '@/lib/look-ahead/goals'
import { isIntentionChoice, type IntentionAnswers, type IntentionKey, type Intentions } from './look-back'

export const CROSSING_STEPS = ['welcome', 'back', 'carry', 'sky', 'intend', 'voices', 'cross', 'renew'] as const
export type CrossingStep = (typeof CROSSING_STEPS)[number]

export const STEP_LABEL: Record<CrossingStep, string> = {
  welcome: 'Welcome', back: 'Look back', carry: 'Carry forward', sky: 'The year ahead',
  intend: 'Intentions', voices: 'Voices', cross: 'Cross over', renew: 'Next year',
}

/** A lapsed member looks back and is pointed to a plan: nothing to build or save yet. */
export function crossingSteps(o: { lapsed: boolean; carry: boolean; sky: boolean; voices: boolean }): CrossingStep[] {
  if (o.lapsed) return ['welcome', 'back', 'renew']
  return CROSSING_STEPS.filter((s) => s !== 'renew' && (s !== 'carry' || o.carry) && (s !== 'sky' || o.sky) && (s !== 'voices' || o.voices))
}

export interface CrossingStudy {
  id: string
  question: string
  sky: string
  progress: string
  open: boolean
  /** The member's own conclusion. Shown to them only; never used for suggestions. */
  conclusion: string | null
  shared: boolean
}

export interface CrossingTopic {
  id: string
  title: string
  astrologer: string
  when: string
  outcome: string | null
  resonated: boolean
}

export interface CrossingRecord {
  studies: CrossingStudy[]
  topics: CrossingTopic[]
  /** Whether the member lets forecast topics into suggestions. */
  forecastsInSuggestions: boolean
}

export type StudyChoice = 'keep' | 'close'

export interface CrossingDraft {
  step: CrossingStep
  intentions: Intentions
  autoFilled: Intentions
  answers: IntentionAnswers | null
  goals: Record<string, { choice: GoalChoice; reshapedTitle: string | null }>
  studies: Record<string, StudyChoice>
}

const LIMIT: Record<IntentionKey, number> = { word: 80, vision: 2000, release: 2000 }

function readIntentions(value: unknown): Intentions {
  const v = isJourneyData(value) ? value : {}
  const get = (k: IntentionKey) => text(v[k], LIMIT[k]) || null
  return { word: get('word'), vision: get('vision'), release: get('release') }
}

export function readCrossingDraft(data: JourneyData, steps: readonly CrossingStep[]): CrossingDraft {
  const intentions = readIntentions(data.intentions)
  let step = oneOf(data.step, steps) ?? 'welcome'
  if ((step === 'voices' || step === 'cross') && !intentions.vision?.trim()) step = 'intend'
  let answers: IntentionAnswers | null = null
  if (isJourneyData(data.answers)) {
    const read = (k: IntentionKey) => {
      const a = (data.answers as JourneyData)[k]
      return isJourneyData(a) && isIntentionChoice(k, a.choice) ? { choice: a.choice, newText: text(a.newText) || null } : { choice: null, newText: null }
    }
    answers = { word: read('word'), vision: read('vision'), release: read('release') }
  }
  const goals: CrossingDraft['goals'] = {}
  if (isJourneyData(data.goals))
    for (const [id, g] of Object.entries(data.goals))
      if (isJourneyData(g) && isGoalChoice(g.choice)) goals[id] = { choice: g.choice, reshapedTitle: text(g.reshapedTitle, MAX_RESHAPED_TITLE) || null }
  const studies: CrossingDraft['studies'] = {}
  if (isJourneyData(data.studies))
    for (const [id, c] of Object.entries(data.studies)) {
      const choice = oneOf(c, ['keep', 'close'] as const)
      if (choice) studies[id] = choice
    }
  return { step, intentions, autoFilled: readIntentions(data.autoFilled), answers, goals, studies }
}

export interface Suggestion { text: string; source: string }

const clip = (s: string, n = 140) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s)

/**
 * Starting points for new intentions. These can end up in the Blueprint, so
 * only shared Self-discovery questions and allowed forecast topics are used,
 * and never a private conclusion.
 */
export function crossingSuggestions(input: {
  priorYear: number
  prior: Intentions
  answers: IntentionAnswers
  goals: ReviewGoal[]
  themes: string[]
  astroWord: { word: string; rationale: string } | null
  sky: JourneyYear | null
  record: CrossingRecord
}): Record<IntentionKey, Suggestion[]> {
  const { prior, answers, goals, record } = input
  const focus = input.sky?.focus ?? []
  const word: Suggestion[] = []
  const vision: Suggestion[] = []
  const release: Suggestion[] = []

  if (input.astroWord) word.push({ text: input.astroWord.word, source: input.astroWord.rationale })
  for (const g of goals.filter((g) => g.choice === 'carry' || g.choice === 'reshape').slice(0, 2))
    vision.push({ text: `I want to keep going with this: ${g.choice === 'reshape' && g.reshapedTitle ? g.reshapedTitle : g.title}`, source: 'A goal coming with you' })
  if (answers.vision.choice === 'came_true' && prior.vision)
    vision.push({ text: 'I want to build on what came true last year.', source: `Your ${input.priorYear} vision came true` })
  const theme = input.themes[0]
  if (theme) vision.push({ text: `I want to give more care to what kept returning last year: ${theme}.`, source: `A theme of your ${input.priorYear}` })
  const study = record.studies.find((s) => s.shared)
  if (study) vision.push({ text: `I want to live with what I noticed while asking: ${study.question}`, source: 'A Self-discovery question you shared' })
  const topic = record.forecastsInSuggestions ? record.topics.find((t) => t.resonated) : undefined
  if (topic) vision.push({ text: `I want to follow up on what resonated last year: ${topic.title}.`, source: `From ${topic.astrologer}'s forecast` })

  for (const f of focus) {
    word.push({ text: f.word, source: `${f.label}: ${f.reasons[0]}` })
    vision.push({ text: f.vision, source: `${f.label}: ${f.reasons[0]}` })
    if (f.release) release.push({ text: f.release, source: `${f.label}: ${f.reasons[0]}` })
  }
  const done = goals.find((g) => g.choice === 'release')
  if (done) release.unshift({ text: `The goal that has done its work: ${done.title}`, source: 'A goal you set down' })
  if (answers.release.choice === 'loosening' && prior.release) release.unshift({ text: prior.release, source: `Still loosening from ${input.priorYear}` })

  const tidy = (list: Suggestion[], max: number) =>
    list.filter((s, i) => list.findIndex((o) => o.text.toLowerCase() === s.text.toLowerCase()) === i).slice(0, max).map((s) => ({ ...s, source: clip(s.source, 220) }))
  return { word: tidy(word, 3), vision: tidy(vision, 4), release: tidy(release, 3) }
}
