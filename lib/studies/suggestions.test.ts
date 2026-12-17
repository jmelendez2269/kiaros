import test from 'node:test'
import assert from 'node:assert/strict'
import { journalSuggestions } from './suggestions'

const pattern = { id: 'sign', pattern_type: 'lunar_sign', pattern_key: 'Pisces' }
const today = '2026-09-30'
const entry = (id: string, day: string, body = 'Painting at the studio') => ({
  id, entry_date: day, body, mood_tag: null, title: null, lunar_sign: 'Pisces', lunar_phase: 'Full',
})
const a = { ...entry('a', '2026-09-01'), title: 'First watercolor' }
const b = { ...entry('b', '2026-09-02'), title: 'Blue skies' }

test('count distinct matching journal days and include only short labels and links', () => {
  const rows = [a, b, { ...b, id: 'c', title: 'Another sketch' }, entry('d', '2026-09-03', 'Walked'), entry('e', '2026-10-01')]
  const [idea] = journalSuggestions(rows, [pattern], [], today)
  assert.equal(idea.count, 2)
  assert.equal(idea.total, 3)
  assert.equal(idea.theme, 'Creativity')
  assert.deepEqual(idea.examples, [
    { day: b.entry_date, id: 'b', title: b.title }, { day: a.entry_date, id: 'a', title: a.title },
  ])
  assert.ok(!JSON.stringify(idea).includes('studio'))
})

test('no suggestions from a single day, a different condition, or an existing question', () => {
  assert.deepEqual(journalSuggestions([a, { ...a, id: 'x' }], [pattern], [], today), [])
  assert.deepEqual(journalSuggestions([a, b], [{ ...pattern, pattern_key: 'Virgo' }], [], today), [])
  const [idea] = journalSuggestions([a, b], [pattern], [], today)
  assert.deepEqual(journalSuggestions([a, b], [pattern], [], today, [{ ...idea, title: idea.question }]), [])
})

test('sky dates match the study engine and results are limited to three distinct themes', () => {
  const text = 'Feeling creative at work with my family after a good sleep'
  const rows = [entry('a', '2026-09-01', text), entry('b', '2026-09-02', text)]
  const retro = { id: 'retro', pattern_type: 'retrograde', pattern_key: 'Neptune' }
  const ideas = journalSuggestions(rows, [retro], [], today)
  assert.equal(new Set(ideas.map((i) => i.theme)).size, 3)
  assert.ok(ideas.every((i) => i.pattern === retro.id && i.count === 2))
  assert.equal(journalSuggestions(rows, [retro, pattern], [], today).length, 3)
})

test('only recorded aspects qualify and invalid sky keys are ignored', () => {
  const aspect = { id: 'aspect', pattern_type: 'aspect', pattern_key: 'Mars:trine:Moon' }
  const skies = [a,b].map((row) => ({ ...row, aspects: [aspect.pattern_key] }))
  assert.deepEqual(journalSuggestions([a,b], [aspect], [], today), [])
  assert.equal(journalSuggestions([a,b], [aspect], skies, today)[0].pattern, aspect.id)
  assert.deepEqual(journalSuggestions([a,b], [{ ...pattern, pattern_type: 'invalid' }], skies, today), [])
})
