import { test } from 'node:test'
import assert from 'node:assert/strict'
import { memoryTitles, needsExcerpt } from '../memory-titles'

test('keep the image or event instead of a short reaction after a pause', () => {
  const labels = memoryTitles([
    { id: 'a', title: null, body: 'All day the studio felt like a garden ive never had time to visit before... in the best way... and I love that' },
    { id: 'b', title: null, body: 'It was amazing. We finished the mural.' },
    { id: 'c', title: null, body: 'I finally took my first solo train trip across the country… in a surprising way.' },
  ])
  assert.equal(labels.get('a'), 'A garden I’ve never had time to visit before')
  assert.equal(labels.get('b'), 'We finished the mural')
  assert.match(labels.get('c')!, /^I finally took my first solo train trip/)
})

test('keep distinct short titles and shorten a longer one at a clause boundary', () => {
  const entries = [
    { id: 'a', title: 'Starting pottery', body: 'Something else' },
    { id: 'b', title: 'Return to the studio with a simple routine that works for me' },
  ]
  assert.deepEqual(needsExcerpt(entries).map((e) => e.id), ['b'])
  assert.deepEqual([...memoryTitles(entries).values()], ['Starting pottery', 'Return to the studio'])
})

test('use personal words instead of placeholders, prompts and aspects', () => {
  const titles = memoryTitles([
    { id: 'a', title: 'Journal entry', body: '## What changed?\nI started painting again.' },
    { id: 'b', title: 'Pluto square your Moon', body: 'I called my sister.' },
    { id: 'c', title: 'Mercury retrograde — Plans for the garden' },
    { id: 'd', title: null, body: 'Today I spent a long time thinking about the garden. I planted beans.' },
  ])
  assert.deepEqual([...titles.values()], [
    'I started painting again', 'I called my sister', 'Plans for the garden', 'I planted beans',
  ])
})

test('distinguish repeats without changing the originals or depending on row order', () => {
  const entries = [
    { id: 'a', title: 'My day', body: 'A fresh start. Moving house.' },
    { id: 'b', title: 'My day', body: 'A fresh start. First day at work.' },
    { id: 'c', title: 'A fresh start' },
  ]
  const labels = memoryTitles(entries)
  assert.equal(labels.get('a'), 'Moving house')
  assert.equal(labels.get('b'), 'First day at work')
  assert.deepEqual(labels, memoryTitles([...entries].reverse()))
  assert.equal(entries[0].title, 'My day')
})

test('bound long excerpts and fall back without inventing content', () => {
  const labels = memoryTitles([
    { id: 'a', title: null, body: 'A very long sentence '.repeat(50) },
    { id: 'b', title: 'Untitled', mood_tag: 'Calm' },
    { id: 'c', title: null },
  ])
  assert.ok(labels.get('a')!.length <= 46)
  assert.equal(labels.get('b'), 'Calm')
  assert.equal(labels.get('c'), 'Personal note')
})
