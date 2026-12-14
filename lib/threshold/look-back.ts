/**
 * The threshold's look back: what the member set for the closing year, and
 * how they answer each one. Pure, so it is unit-testable; loading and saving
 * live in ./look-back-load.
 *
 * Each kind of intention gets answers that fit it. A vision can come true or
 * keep unfolding, a release can be set down or still be loosening; none of
 * the answers is a failure, and nothing is scored.
 */

import { isGoalChoice, type GoalChoice } from '@/lib/look-ahead/goals'

export type IntentionKey = 'word' | 'vision' | 'release'
export const INTENTION_KEYS: readonly IntentionKey[] = ['word', 'vision', 'release']

export type WordChoice = 'keep' | 'rest' | 'new'
export type VisionChoice = 'came_true' | 'unfolding' | 'changed' | 'done'
export type ReleaseChoice = 'set_down' | 'loosening' | 'kept'
export type IntentionChoice = WordChoice | VisionChoice | ReleaseChoice

export interface ChoiceOption<C extends string> {
  value: C
  label: string
  hint: string
}

export interface IntentionCopy<C extends string> {
  label: string
  question: string
  options: ChoiceOption<C>[]
}

/** The question and answers for each kind, with the years filled in. */
export function intentionCopy(priorYear: number, planYear: number) {
  return {
    word: {
      label: `Your word for ${priorYear}`,
      question: 'Did this word hold you?',
      options: [
        { value: 'keep', label: 'Keep it with me', hint: `It comes into ${planYear} as your word.` },
        { value: 'rest', label: 'Let it rest', hint: 'It did what it came to do.' },
        { value: 'new', label: 'Let a new word find me', hint: `You'll choose one for ${planYear} next.` },
      ],
    } satisfies IntentionCopy<WordChoice>,
    vision: {
      label: `Your vision for ${priorYear}`,
      question: 'How did it unfold?',
      options: [
        { value: 'came_true', label: 'It came true', hint: 'Honoured and complete.' },
        { value: 'unfolding', label: 'Still unfolding', hint: `It comes into ${planYear} as it is.` },
        { value: 'changed', label: 'It changed shape', hint: 'Write it the way it reads now.' },
        { value: 'done', label: 'It’s done its work', hint: 'Set down with thanks.' },
      ],
    } satisfies IntentionCopy<VisionChoice>,
    release: {
      label: `What you were releasing in ${priorYear}`,
      question: 'How is the letting go?',
      options: [
        { value: 'set_down', label: 'It’s set down', hint: 'Released. It stays in the year it belongs to.' },
        { value: 'loosening', label: 'Still loosening', hint: `You keep releasing it in ${planYear}.` },
        { value: 'kept', label: 'I want to keep it after all', hint: 'It can become part of your vision.' },
      ],
    } satisfies IntentionCopy<ReleaseChoice>,
  }
}

const CHOICES_BY_KEY: Record<IntentionKey, readonly string[]> = {
  word: ['keep', 'rest', 'new'],
  vision: ['came_true', 'unfolding', 'changed', 'done'],
  release: ['set_down', 'loosening', 'kept'],
}

export function isIntentionChoice(key: IntentionKey, value: unknown): value is IntentionChoice {
  return typeof value === 'string' && CHOICES_BY_KEY[key].includes(value)
}

export interface Intentions {
  word: string | null
  vision: string | null
  release: string | null
}

export interface IntentionAnswer {
  choice: IntentionChoice | null
  /** The vision in new words, when it changed shape. */
  newText: string | null
}

export type IntentionAnswers = Record<IntentionKey, IntentionAnswer>

export const EMPTY_ANSWERS: IntentionAnswers = {
  word: { choice: null, newText: null },
  vision: { choice: null, newText: null },
  release: { choice: null, newText: null },
}

/**
 * What each answer puts in the new year's intentions: the field it fills,
 * or null for a field it leaves open. A field the member answered with
 * nothing (or did not answer) is left open too.
 */
export function intentionsFromAnswers(prior: Intentions, answers: IntentionAnswers): Intentions {
  const vision =
    answers.vision.choice === 'unfolding' ? prior.vision
      : answers.vision.choice === 'changed' ? (answers.vision.newText?.trim() || prior.vision)
        : null
  return {
    word: answers.word.choice === 'keep' ? prior.word : null,
    vision,
    release: answers.release.choice === 'loosening' ? prior.release : null,
  }
}

/** The older yes/no record on year_thresholds.carried, kept in step with the answers. */
export function carriedFromAnswers(answers: IntentionAnswers): Record<IntentionKey, boolean> {
  return {
    word: answers.word.choice === 'keep',
    vision: answers.vision.choice === 'unfolding' || answers.vision.choice === 'changed',
    release: answers.release.choice === 'loosening',
  }
}

/** What the member honoured or set down, for the Build summary. */
export function honouredFromAnswers(prior: Intentions, answers: IntentionAnswers): { cameTrue: string[]; setDown: string[]; kept: string | null } {
  const cameTrue: string[] = []
  const setDown: string[] = []
  if (answers.vision.choice === 'came_true' && prior.vision) cameTrue.push(prior.vision)
  if (answers.vision.choice === 'done' && prior.vision) setDown.push(prior.vision)
  if (answers.word.choice === 'rest' && prior.word) setDown.push(`The word “${prior.word}”`)
  if (answers.release.choice === 'set_down' && prior.release) setDown.push(prior.release)
  return { cameTrue, setDown, kept: answers.release.choice === 'kept' ? prior.release : null }
}

// ─── Item keys ─────────────────────────────────────────────────────────

export type LookBackItemKey = IntentionKey | `goal:${string}`

const GOAL_KEY_RE = /^goal:[0-9a-f-]{36}$/i

export function parseItemKey(value: unknown): { kind: 'intention'; key: IntentionKey } | { kind: 'goal'; key: LookBackItemKey; goalId: string } | null {
  if (value === 'word' || value === 'vision' || value === 'release') return { kind: 'intention', key: value }
  if (typeof value === 'string' && GOAL_KEY_RE.test(value)) return { kind: 'goal', key: value.toLowerCase() as LookBackItemKey, goalId: value.slice(5).toLowerCase() }
  return null
}

export function goalItemKey(goalId: string): LookBackItemKey {
  return `goal:${goalId.toLowerCase()}`
}

export const MAX_NEW_TEXT = 2000

/** Validates a save request for one item. Returns the clean value, or a message for the member. */
export function parseItemAnswer(body: unknown):
  | { ok: true; value: { kind: 'intention'; key: IntentionKey; choice: IntentionChoice | null; newText: string | null } }
  | { ok: true; value: { kind: 'goal'; key: LookBackItemKey; goalId: string; choice: GoalChoice; reshapedTitle: string | null } }
  | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Invalid request.' }
  const { key, choice, newText } = body as Record<string, unknown>
  const item = parseItemKey(key)
  if (!item) return { ok: false, error: 'That item was not found.' }
  const text = typeof newText === 'string' ? newText.trim() : ''
  if (item.kind === 'goal') {
    if (!isGoalChoice(choice)) return { ok: false, error: 'Choose one of the four answers for this goal.' }
    if (text.length > 200) return { ok: false, error: 'That is a little long. Try a shorter line.' }
    return { ok: true, value: { kind: 'goal', key: item.key, goalId: item.goalId, choice, reshapedTitle: choice === 'reshape' ? text || null : null } }
  }
  if (choice !== null && !isIntentionChoice(item.key, choice)) return { ok: false, error: 'Choose one of the answers shown.' }
  if (text.length > MAX_NEW_TEXT) return { ok: false, error: 'That is a little long. Try a shorter version.' }
  const keepsText = item.key === 'vision' && choice === 'changed'
  return { ok: true, value: { kind: 'intention', key: item.key, choice: choice ?? null, newText: keepsText ? text || null : null } }
}

// ─── The written look back for one item ────────────────────────────────

export interface LookBackReading {
  /** Two or three sentences on what this looked like in the member's year. */
  summary: string
  /** Dated moments from their own record, oldest first. Empty when the year was read from the sky. */
  moments: Array<{ date: string; line: string }>
  /** A sentence or two on the sky that touched it, or null. */
  sky: string | null
  /** One open question to sit with, or to bring to Stelloquy. */
  question: string
  /** record: their own record speaks to it. sky: little was recorded, so the sky leads. */
  basis: 'record' | 'sky'
}

/** The text a reading was written from: a changed text is read again. */
export function readingSource(text: string): string {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return `v1:${text.length}:${(h >>> 0).toString(36)}`
}

// ─── Choosing which records speak to an item ───────────────────────────

const STOPWORDS = new Set(
  ('about above after again against also among and another any around away back be because been before being below between both but by can could did does doing done down during each else even every few for from further get gets getting going had has have having here hers herself him himself his how into its itself just less like more most much must myself need nor not now off once only other ours ourselves out over own really same she should some such than that the their theirs them themselves then there these they thing things this those through too under until very want wants was way were what when where which while who whom why will with within without would year years your yours yourself yourselves feel feeling make making more less lot lots less able being still into onto upon each ever every much many maybe might shall something someone time times day days week weeks month months')
    .split(' '),
)

/** The words in a text worth matching on: lower case, four letters or more, not common filler, cut to a stem. */
export function keyStems(text: string): Set<string> {
  const out = new Set<string>()
  for (const raw of text.toLowerCase().match(/[a-z][a-z'’-]{3,}/g) ?? []) {
    const word = raw.replace(/['’-]/g, '')
    if (word.length < 4 || STOPWORDS.has(word)) continue
    out.add(word.slice(0, 5))
  }
  return out
}

export interface ScorableRecord {
  id: string
  kind: string
  date: string
  title: string
  text: string
  goalId: string | null
}

/**
 * The records most likely to speak to an item, best first. A record tied to
 * the goal itself always counts; others count by the words they share with
 * the item. Records that share nothing are left out: an unrelated entry is
 * never offered as evidence.
 */
export function relevantRecords<R extends ScorableRecord>(itemText: string, records: readonly R[], opts: { goalId?: string | null; limit?: number } = {}): R[] {
  const stems = keyStems(itemText)
  const limit = opts.limit ?? 14
  const scored: Array<{ record: R; score: number }> = []
  for (const record of records) {
    let score = 0
    if (opts.goalId && record.goalId === opts.goalId) score += 6
    if (stems.size) {
      const words = keyStems(`${record.title} ${record.text}`)
      for (const s of stems) if (words.has(s)) score += 1
    }
    if (score > 0) scored.push({ record, score })
  }
  scored.sort((a, b) => b.score - a.score || a.record.date.localeCompare(b.record.date))
  return scored.slice(0, limit).map((s) => s.record).sort((a, b) => a.date.localeCompare(b.date))
}

// ─── Talking it through with Stelloquy ─────────────────────────────────

export interface LookBackItemForPrompt {
  label: string
  text: string
  reading: LookBackReading | null
}

/** The first message in a Stelloquy conversation about one item. */
export function stelloquyLookBackPrompt(item: LookBackItemForPrompt, priorYear: number, planYear: number): string {
  const lines = [
    `I'm closing ${priorYear} and looking back at ${item.label.toLowerCase()}: “${item.text.trim().slice(0, 600)}”.`,
  ]
  if (item.reading) {
    lines.push(`The look back noticed: ${item.reading.summary}`)
    if (item.reading.sky) lines.push(item.reading.sky)
    lines.push(`The question it left me with: ${item.reading.question}`)
  }
  lines.push(
    `Can you help me talk through what this actually looked like for me in ${priorYear}, drawing on what you know of my year and my chart, and what I might want to do with it going into ${planYear}? Ask me a question or two before you suggest anything.`,
  )
  return lines.join('\n\n')
}

