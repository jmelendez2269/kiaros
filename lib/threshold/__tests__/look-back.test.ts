/**
 * The threshold's look back: answers, what they fill in, and which records speak to an item.
 * Run: npx tsx --test lib/threshold/__tests__/look-back.test.ts
 */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  EMPTY_ANSWERS,
  carriedFromAnswers,
  honouredFromAnswers,
  intentionsFromAnswers,
  parseItemAnswer,
  parseItemKey,
  readingSource,
  relevantRecords,
  stelloquyLookBackPrompt,
  type IntentionAnswers,
} from '../look-back'
import { assembleThresholdLookBackUserPrompt } from '../../ai/threshold-look-back-system-prompt'
import { priorIntentionAnswersToText, goalChoicesToText } from '../../ai/blueprint-system-prompt'

const GOAL = '0b7c1f6e-2a4d-4c3e-9a51-2f1e8d7c6b5a'
const prior = { word: 'Root', vision: 'Write the book and move somewhere quieter', release: 'Saying yes to everything' }

function answers(partial: Partial<IntentionAnswers>): IntentionAnswers {
  return { ...EMPTY_ANSWERS, ...partial }
}

describe('intentionsFromAnswers', () => {
  it('fills what continues and leaves the rest open', () => {
    const a = answers({
      word: { choice: 'keep', newText: null },
      vision: { choice: 'unfolding', newText: null },
      release: { choice: 'loosening', newText: null },
    })
    assert.deepEqual(intentionsFromAnswers(prior, a), prior)
  })
  it('a vision that changed shape comes in its new words', () => {
    const a = answers({ vision: { choice: 'changed', newText: '  Finish the book, slowly  ' } })
    assert.equal(intentionsFromAnswers(prior, a).vision, 'Finish the book, slowly')
  })
  it('what came true, rested or was set down leaves the field open', () => {
    const a = answers({
      word: { choice: 'rest', newText: null },
      vision: { choice: 'came_true', newText: null },
      release: { choice: 'set_down', newText: null },
    })
    assert.deepEqual(intentionsFromAnswers(prior, a), { word: null, vision: null, release: null })
  })
  it('no answer leaves everything open', () => {
    assert.deepEqual(intentionsFromAnswers(prior, EMPTY_ANSWERS), { word: null, vision: null, release: null })
  })
})

describe('carried and honoured', () => {
  it('keeps the older yes/no record in step', () => {
    const a = answers({ vision: { choice: 'changed', newText: 'x' }, release: { choice: 'kept', newText: null } })
    assert.deepEqual(carriedFromAnswers(a), { word: false, vision: true, release: false })
  })
  it('names what came true, what was set down, and what was kept', () => {
    const a = answers({
      word: { choice: 'rest', newText: null },
      vision: { choice: 'came_true', newText: null },
      release: { choice: 'kept', newText: null },
    })
    const h = honouredFromAnswers(prior, a)
    assert.deepEqual(h.cameTrue, [prior.vision])
    assert.deepEqual(h.setDown, ['The word “Root”'])
    assert.equal(h.kept, prior.release)
  })
})

describe('parsing', () => {
  it('reads intention and goal keys', () => {
    assert.deepEqual(parseItemKey('vision'), { kind: 'intention', key: 'vision' })
    assert.deepEqual(parseItemKey(`goal:${GOAL.toUpperCase()}`), { kind: 'goal', key: `goal:${GOAL}`, goalId: GOAL })
    assert.equal(parseItemKey('goal:nope'), null)
    assert.equal(parseItemKey('carry'), null)
  })
  it('accepts only answers that fit the item', () => {
    assert.equal(parseItemAnswer({ key: 'release', choice: 'came_true' }).ok, false)
    assert.equal(parseItemAnswer({ key: 'word', choice: 'keep' }).ok, true)
    assert.equal(parseItemAnswer({ key: `goal:${GOAL}`, choice: 'loosening' }).ok, false)
  })
  it('keeps new words only for a vision that changed shape, and a goal reshaped', () => {
    const v = parseItemAnswer({ key: 'vision', choice: 'changed', newText: ' New words ' })
    assert.ok(v.ok && v.value.kind === 'intention' && v.value.newText === 'New words')
    const u = parseItemAnswer({ key: 'vision', choice: 'unfolding', newText: 'ignored' })
    assert.ok(u.ok && u.value.kind === 'intention' && u.value.newText === null)
    const g = parseItemAnswer({ key: `goal:${GOAL}`, choice: 'complete', newText: 'ignored' })
    assert.ok(g.ok && g.value.kind === 'goal' && g.value.reshapedTitle === null)
  })
  it('allows clearing an answer', () => {
    const r = parseItemAnswer({ key: 'word', choice: null })
    assert.ok(r.ok && r.value.kind === 'intention' && r.value.choice === null)
  })
})

describe('relevantRecords', () => {
  const records = [
    { id: 'journal:1', kind: 'journal', date: '2026-03-02', title: 'Morning pages', text: 'Wrote two chapters of the book today.', goalId: null },
    { id: 'journal:2', kind: 'journal', date: '2026-01-10', title: 'Groceries', text: 'Bought bread.', goalId: null },
    { id: 'task:3', kind: 'task', date: '2026-05-20', title: 'Call the agent', text: 'Call the agent', goalId: GOAL },
    { id: 'log:4', kind: 'log', date: '2026-02-01', title: 'Daily check-in', text: 'Quieter evenings, writing by the window.', goalId: null },
  ]
  it('keeps records that share words, oldest first, and leaves unrelated ones out', () => {
    const out = relevantRecords(prior.vision, records)
    assert.deepEqual(out.map((r) => r.id), ['log:4', 'journal:1'])
  })
  it('always counts a record tied to the goal itself', () => {
    const out = relevantRecords('Publish', records, { goalId: GOAL })
    assert.deepEqual(out.map((r) => r.id), ['task:3'])
  })
})

describe('prompts', () => {
  it('a changed text reads again', () => {
    assert.notEqual(readingSource('Root'), readingSource('Roots'))
    assert.equal(readingSource('Root'), readingSource('Root'))
  })
  it('the Stelloquy opener names the item and the year, and asks before suggesting', () => {
    const text = stelloquyLookBackPrompt({ label: 'Your vision for 2026', text: prior.vision, reading: null }, 2026, 2027)
    assert.match(text, /closing 2026/)
    assert.match(text, /Write the book/)
    assert.match(text, /going into 2027/)
  })
  it('the reading prompt says when nothing speaks to the item', () => {
    const p = assembleThresholdLookBackUserPrompt({ priorYear: 2026, planYear: 2027, label: 'Your word', kind: 'word', text: 'Root', records: [], recordedDays: 3, sky: [], bigThree: null })
    assert.match(p, /None that speak to this one/)
  })
  it('the Blueprint reads the look back answers and honoured goals', () => {
    const t = priorIntentionAnswersToText([{ key: 'release', text: 'Saying yes', choice: 'loosening', newText: null }], 2026)!
    assert.match(t, /Releasing in 2026: "Saying yes"/)
    assert.match(t, /still loosening/)
    assert.equal(priorIntentionAnswersToText([], 2026), null)
    assert.match(goalChoicesToText([{ title: 'Run a 10k', choice: 'complete', reshapedTitle: null }])!, /Came true last year/)
  })
})
