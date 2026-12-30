import test from 'node:test'
import assert from 'node:assert/strict'
import { applyWordings, checkThemes, checkWordings, relatedTags, tagAspect, themesFor, topicsForSky } from './shared-themes'
import { memoryTitles } from './memory-titles'
import { suggestRelated, matchesFor, contextFor } from './map-explorer'
import { suggestions } from '../connections/explorer'
import { allowedContext, contextBlock, studyProgress, topicsIn, type ContextTopic } from '../context/shared'
import type { Suggestion } from '../studies/suggestions'
import type { Capture } from './map-history'

const topic: ContextTopic = { id: 't', forecast_id: 'f', title: 'Revisit projects', take: 'Slow down.', astrologer: 'Ana', period_start: '2027-02-10', period_end: '2027-03-04', cycle_id: 'retrograde:Mercury:2027-02-10', theme: 'Work', href: '/x', when: 'Feb' }
const idea: Suggestion = { pattern: 'p', theme: 'Creativity', question: 'Q', condition_type: 'lunar_sign', condition_key: 'Leo', total: 3, count: 2, examples: [{ id: 'a', day: '2026-01-01', title: 'A' }] }

test('themes keep only sent entries and known themes, with keywords as fallback', () => {
  assert.deepEqual(checkThemes([{ id: 'a', title: '“Painting at dawn.”', themes: ['creativity', 'Nope'] }, { id: 'z', title: 'x', themes: [] }], [{ id: 'a' }]),
    [{ entry_id: 'a', title: 'Painting at dawn', themes: ['Creativity'] }])
  assert.deepEqual(themesFor(undefined, 'my job'), ['Work'])
  assert.deepEqual(themesFor({ title: 't', themes: [] }, 'my job'), [])
  assert.equal(memoryTitles([{ id: 'a', title: null, body: 'Something happened here.', saved: 'Dawn painting' }]).get('a'), 'Dawn painting')
})

test('wording must cite real entries and the real sky', () => {
  const w = { idea: 0, condition_type: 'lunar_sign', condition_key: 'Leo', question: 'Did I sketch before breakfast today?', entry_ids: ['a'] }
  const ok = checkWordings([w], [idea])
  assert.equal(ok.length, 1)
  assert.equal(applyWordings([idea], ok)[0].question, w.question)
  for (const bad of [{ entry_ids: ['b'] }, { condition_key: 'Aries' }, { idea: 3 }, { question: 'Did the Moon help me today?' }, { question: 'Tell me more' }])
    assert.deepEqual(checkWordings([{ ...w, ...bad }], [idea]), [])
})

test('topics meet patterns, connections and the mind map', () => {
  assert.equal(topicsForSky([topic], 'retrograde', 'Mercury', '2027-01-01').length, 1)
  assert.equal(topicsForSky([topic], 'retrograde', 'Venus', '2027-01-01').length, 0)
  const take = { key: 'take:t', label: 'Revisit projects · Ana', day: '2027-02-10', detail: 'Work' }
  const pattern = { key: 'pattern:p', label: 'Mercury', day: '2026-05-01', detail: 'retrograde' }
  const hints = { 'take:t': { themes: ['Work' as const], sky: 'retrograde|Mercury', end: '2027-03-04' } }
  assert.match(suggestions(take, [pattern], hints)[0].reason, /Same sky event/)
  assert.equal(suggestions(pattern, [take], hints).length, 1)
  assert.equal(tagAspect('transiting Saturn square natal Sun'), 'Saturn:square:Sun')
  assert.deepEqual(relatedTags(['theme:career-transition', 'transit_aspect:Saturn:square:Sun', 'theme:rest'], ['Work'], { condition_type: 'aspect', condition_key: 'Saturn:square:Sun' }),
    ['theme:career-transition', 'transit_aspect:Saturn:square:Sun'])
  const history = [{ id: 'c', day: '2026-05-01', topics: [{ kind: 'theme', label: 'work' }] }] as Capture[]
  const ctx = suggestRelated(contextFor([take], [], history), history, hints)
  assert.match(matchesFor(ctx, ['theme:work'], ['c'], new Map([['c', '2026-05-01']]), { start: '2026-01-01', end: '2026-12-31' })[0].reason, /related theme/)
})

test('shared context respects choices and the period', () => {
  const s = { id: 's', title: 'Did I rest?', condition_type: 'lunar_phase' as const, condition_key: 'Full', started: '2027-01-01', finished: null, direction: 'unknown' as const, conclusion: 'SECRET' }
  const answers = [{ study_id: 's', day: '2027-01-05', outcome: 'yes' as const, matched: true }, { study_id: 's', day: '2027-02-05', outcome: 'no' as const, matched: true }]
  const p = studyProgress(s, answers, '2027-02-01', '2027-02-28')
  assert.deepEqual([p.answers, p.inside.yes], [1, 0])
  assert.deepEqual(allowedContext({ topics: [topic], studies: [p] }, false), { topics: [], studies: [] })
  const block = contextBlock(allowedContext({ topics: [topic], studies: [{ ...p, shared: true }] }, true))
  assert.match(block, /Ana \(astrologer\)/)
  assert.ok(!block.includes('SECRET'))
  assert.equal(topicsIn([{ ...topic, period_start: '2027-01-01', period_end: '2027-12-31' }], '2027-02-01', '2027-02-28').length, 0)
})
